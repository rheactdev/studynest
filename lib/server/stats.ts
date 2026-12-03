import { getDb } from './db'
import { addDays, dayRange, localDay, weekStart } from './days'

// A day counts toward a streak once at least this much was watched.
const streakMinimumSeconds = 60
const dailyChartDays = 30
const sparklineDays = 14
const heatmapWeeks = 16
const completionWeeks = 12
// Courses beyond this many in the daily chart are grouped as "Other".
const dailyChartCourses = 5

export const weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export type DailyChartData = {
  series: { key: string; label: string }[]
  rows: ({ day: string; label: string } & Record<string, number | string>)[]
}

export type HeatmapData = {
  rows: string[]
  cols: string[]
  cells: { row: string; col: string; value: number }[]
}

export type CourseStats = {
  id: number
  slug: string
  name: string
  creator: string | null
  watchedSeconds: number
  // Minutes per day, oldest first.
  recentMinutes: number[]
  lessonsCompleted: number
  lessonsTotal: number
  lastWatched: string | null
}

export type Stats = {
  todaySeconds: number
  lastWeekSeconds: number
  previousWeekSeconds: number
  allTimeSeconds: number
  currentStreak: number
  longestStreak: number
  lessonsCompleted: number
  lessonsTotal: number
  hasWatchTime: boolean
  daily: DailyChartData
  heatmap: HeatmapData
  completionsByWeek: { week: string; label: string; lessons: number }[]
  courses: CourseStats[]
}

type CourseRow = {
  id: number
  slug: string
  course_name: string
  creator: string | null
  lessons_total: number
  lessons_completed: number | null
  last_watched_at: string | null
}

const shortDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
})

function dayLabel(day: string) {
  return shortDate.format(new Date(`${day}T00:00:00Z`))
}

function toMinutes(seconds: number) {
  return Math.round((seconds / 60) * 10) / 10
}

function sumDays(totals: Map<string, number>, start: string, end: string) {
  let seconds = 0
  for (const [day, value] of totals) {
    if (day >= start && day <= end) seconds += value
  }
  return seconds
}

function streaks(totals: Map<string, number>, today: string) {
  const activeDays = [...totals]
    .filter(([, seconds]) => seconds >= streakMinimumSeconds)
    .map(([day]) => day)
    .sort()
  const active = new Set(activeDays)

  let longestStreak = 0
  let run = 0
  let previous: string | null = null
  for (const day of activeDays) {
    run = previous && addDays(previous, 1) === day ? run + 1 : 1
    longestStreak = Math.max(longestStreak, run)
    previous = day
  }

  // A streak is still going if you watched yesterday but not yet today.
  let currentStreak = 0
  let day = active.has(today) ? today : addDays(today, -1)
  while (active.has(day)) {
    currentStreak += 1
    day = addDays(day, -1)
  }

  return { currentStreak, longestStreak }
}

// "Today", "Yesterday", "3 days ago", or a date, for a SQLite UTC timestamp.
function relativeDay(timestamp: string, today: string, timeZone: string) {
  const day = localDay(new Date(`${timestamp.replace(' ', 'T')}Z`), timeZone)
  const daysAgo = Math.round(
    (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86_400_000,
  )

  if (daysAgo <= 0) return 'Today'
  if (daysAgo === 1) return 'Yesterday'
  if (daysAgo < 7) return `${daysAgo} days ago`
  return dayLabel(day)
}

export function getStats(timeZone: string, now = new Date()): Stats {
  const db = getDb()
  const today = localDay(now, timeZone)

  const dailyTotals = new Map(
    (
      db.prepare('SELECT day, SUM(seconds) AS seconds FROM watch_time GROUP BY day').all() as {
        day: string
        seconds: number
      }[]
    ).map((row) => [row.day, row.seconds]),
  )

  const recentStart = addDays(today, -(Math.max(dailyChartDays, sparklineDays) - 1))
  const recentByCourse = db
    .prepare(
      `
        SELECT day, course_id, SUM(seconds) AS seconds
        FROM watch_time
        WHERE day >= ?
        GROUP BY day, course_id
      `,
    )
    .all(recentStart) as { day: string; course_id: number | null; seconds: number }[]

  const watchedByCourse = new Map(
    (
      db
        .prepare('SELECT course_id, SUM(seconds) AS seconds FROM watch_time GROUP BY course_id')
        .all() as { course_id: number | null; seconds: number }[]
    ).map((row) => [row.course_id, row.seconds]),
  )

  const courseRows = db
    .prepare(
      `
        SELECT
          c.id,
          c.slug,
          c.course_name,
          c.creator,
          COUNT(l.id) AS lessons_total,
          SUM(CASE WHEN p.completed = 1 THEN 1 ELSE 0 END) AS lessons_completed,
          MAX(p.updated_at) AS last_watched_at
        FROM courses c
        LEFT JOIN lessons l ON l.course_id = c.id AND l.unavailable = 0
        LEFT JOIN progress p ON p.lesson_id = l.id
        GROUP BY c.id
        ORDER BY c.course_name COLLATE NOCASE ASC
      `,
    )
    .all() as CourseRow[]

  const sparklineDayList = dayRange(addDays(today, -(sparklineDays - 1)), today)
  const courses: CourseStats[] = courseRows.map((row) => {
    const recent = new Map(
      recentByCourse.filter((r) => r.course_id === row.id).map((r) => [r.day, r.seconds]),
    )

    return {
      id: row.id,
      slug: row.slug,
      name: row.course_name,
      creator: row.creator,
      watchedSeconds: watchedByCourse.get(row.id) ?? 0,
      recentMinutes: sparklineDayList.map((day) => toMinutes(recent.get(day) ?? 0)),
      lessonsCompleted: row.lessons_completed ?? 0,
      lessonsTotal: row.lessons_total,
      lastWatched: row.last_watched_at ? relativeDay(row.last_watched_at, today, timeZone) : null,
    }
  })

  return {
    todaySeconds: dailyTotals.get(today) ?? 0,
    lastWeekSeconds: sumDays(dailyTotals, addDays(today, -6), today),
    previousWeekSeconds: sumDays(dailyTotals, addDays(today, -13), addDays(today, -7)),
    allTimeSeconds: [...dailyTotals.values()].reduce((sum, seconds) => sum + seconds, 0),
    ...streaks(dailyTotals, today),
    lessonsCompleted: courses.reduce((sum, course) => sum + course.lessonsCompleted, 0),
    lessonsTotal: courses.reduce((sum, course) => sum + course.lessonsTotal, 0),
    hasWatchTime: dailyTotals.size > 0,
    daily: dailyChart(recentByCourse, courses, today),
    heatmap: heatmap(dailyTotals, today),
    completionsByWeek: completionsByWeek(timeZone, today),
    courses,
  }
}

function dailyChart(
  recentByCourse: { day: string; course_id: number | null; seconds: number }[],
  courses: CourseStats[],
  today: string,
): DailyChartData {
  const days = dayRange(addDays(today, -(dailyChartDays - 1)), today)
  const inRange = recentByCourse.filter((row) => row.day >= days[0])

  // The courses watched most in the chart's range get their own color.
  const secondsByCourse = new Map<number | null, number>()
  for (const row of inRange) {
    secondsByCourse.set(row.course_id, (secondsByCourse.get(row.course_id) ?? 0) + row.seconds)
  }
  const topCourseIds = [...secondsByCourse]
    .filter(([courseId]) => courseId !== null)
    .sort((a, b) => b[1] - a[1])
    .slice(0, dailyChartCourses)
    .map(([courseId]) => courseId as number)

  const keyForCourse = new Map(topCourseIds.map((courseId, index) => [courseId, `course${index}`]))
  const series = topCourseIds.map((courseId) => ({
    key: keyForCourse.get(courseId)!,
    label: courses.find((course) => course.id === courseId)?.name ?? 'Removed course',
  }))
  const hasOther = inRange.some((row) => row.course_id === null || !keyForCourse.has(row.course_id))
  if (hasOther) series.push({ key: 'other', label: 'Other' })

  const rows = days.map((day) => {
    const seconds = new Map(series.map(({ key }) => [key, 0]))
    for (const entry of inRange.filter((r) => r.day === day)) {
      const key = (entry.course_id !== null && keyForCourse.get(entry.course_id)) || 'other'
      seconds.set(key, (seconds.get(key) ?? 0) + entry.seconds)
    }

    const row: { day: string; label: string } & Record<string, number | string> = {
      day,
      label: dayLabel(day),
    }
    for (const [key, value] of seconds) row[key] = toMinutes(value)
    return row
  })

  return { series, rows }
}

// One row per week, oldest first, and one column per weekday. Weeks run down the side so their
// labels read flat; across the top they would need tilting and crowd each other.
function heatmap(dailyTotals: Map<string, number>, today: string): HeatmapData {
  const firstWeek = addDays(weekStart(today), -7 * (heatmapWeeks - 1))
  const weeks = Array.from({ length: heatmapWeeks }, (_, index) => addDays(firstWeek, index * 7))
  const rows = weeks.map(dayLabel)

  const cells = weeks.flatMap((week, weekIndex) =>
    weekdayLabels.map((col, weekday) => {
      const seconds = dailyTotals.get(addDays(week, weekday)) ?? 0
      // Any watching shows as at least 0.1 minutes, so a short day isn't shaded like an empty one.
      const value = seconds > 0 ? Math.max(0.1, toMinutes(seconds)) : 0
      return { row: rows[weekIndex], col, value }
    }),
  )

  return { rows, cols: weekdayLabels, cells }
}

function completionsByWeek(timeZone: string, today: string) {
  const firstWeek = addDays(weekStart(today), -7 * (completionWeeks - 1))
  const counts = new Map<string, number>()

  const rows = getDb()
    .prepare('SELECT completed_at FROM progress WHERE completed = 1 AND completed_at IS NOT NULL')
    .all() as { completed_at: string }[]
  for (const { completed_at } of rows) {
    const completed = new Date(completed_at)
    if (Number.isNaN(completed.getTime())) continue
    const week = weekStart(localDay(completed, timeZone))
    if (week >= firstWeek) counts.set(week, (counts.get(week) ?? 0) + 1)
  }

  return Array.from({ length: completionWeeks }, (_, index) => {
    const week = addDays(firstWeek, index * 7)
    return { week, label: dayLabel(week), lessons: counts.get(week) ?? 0 }
  })
}
