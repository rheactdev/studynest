import Link from 'next/link'
import { connection } from 'next/server'
import { CalendarDays, Clock, Flame, GraduationCap, Infinity as AllTime } from 'lucide-react'

import { ActivityHeatmap } from '@/components/stats/ActivityHeatmap'
import { CompletionsChart } from '@/components/stats/CompletionsChart'
import { DailyWatchChart } from '@/components/stats/DailyWatchChart'
import { WatchSparkline } from '@/components/stats/WatchSparkline'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { StatCard } from '@/components/ui/stat-card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { getTimeZone } from '@/lib/server/settings'
import { getStats } from '@/lib/server/stats'
import { formatDuration } from '@/lib/utils'

export const runtime = 'nodejs'

const cardClassName =
  'border-3 border-foreground bg-card shadow-[4px_4px_0px_hsl(var(--shadow-color))]'
const cardHeaderClassName = 'border-b-3 border-foreground'
const cardTitleClassName = 'font-heading tracking-wide uppercase'

function percent(part: number, whole: number) {
  return whole ? Math.round((part / whole) * 100) : 0
}

function days(count: number) {
  return `${count} ${count === 1 ? 'day' : 'days'}`
}

// "+25%" against the week before, or nothing when there is no week before to compare with.
function weekChange(lastWeek: number, previousWeek: number) {
  if (!previousWeek) return null
  const change = Math.round(((lastWeek - previousWeek) / previousWeek) * 100)
  return {
    change: `${change > 0 ? '+' : ''}${change}%`,
    trend: change > 0 ? ('up' as const) : change < 0 ? ('down' as const) : ('neutral' as const),
  }
}

function EmptyChart({ children }: { children: React.ReactNode }) {
  return <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
}

const noWatchTime = 'Watch time is recorded from now on. Play a lesson to start.'

export default async function StatsPage() {
  // Stats change with every lesson you watch, so read them at request time.
  await connection()
  const stats = getStats(getTimeZone())
  const lastWeekChange = weekChange(stats.lastWeekSeconds, stats.previousWeekSeconds)
  const hasRecentActivity = stats.heatmap.cells.some((cell) => cell.value > 0)
  const hasRecentCompletions = stats.completionsByWeek.some((week) => week.lessons > 0)

  return (
    <main className="relative isolate min-h-screen flex-1 overflow-hidden bg-background">
      <div className="grid-pattern pointer-events-none absolute inset-0 z-0 opacity-20"></div>
      <section className="relative z-10 container mx-auto space-y-8 px-4 py-6 sm:px-6 lg:px-8">
        <h1 className="mt-2 text-4xl leading-none font-black font-semibold tracking-normal uppercase">
          Stats
        </h1>

        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-5">
          <StatCard
            colorScheme="accent"
            icon={<Clock aria-hidden="true" className="size-6" />}
            title="Today"
            value={formatDuration(stats.todaySeconds)}
            variant="compact"
          />
          <StatCard
            change={lastWeekChange?.change}
            colorScheme="info"
            comparison="vs the week before"
            icon={<CalendarDays aria-hidden="true" className="size-6" />}
            title="Last 7 days"
            trend={lastWeekChange?.trend}
            value={formatDuration(stats.lastWeekSeconds)}
            variant="compact"
          />
          <StatCard
            colorScheme="secondary"
            icon={<AllTime aria-hidden="true" className="size-6" />}
            title="All time"
            value={formatDuration(stats.allTimeSeconds)}
            variant="compact"
          />
          <StatCard
            change={`Best ${days(stats.longestStreak)}`}
            colorScheme="warning"
            comparison=""
            icon={<Flame aria-hidden="true" className="size-6" />}
            title="Streak"
            value={days(stats.currentStreak)}
            variant="compact"
          />
          <StatCard
            colorScheme="success"
            icon={<GraduationCap aria-hidden="true" className="size-6" />}
            progress={{
              value: percent(stats.lessonsCompleted, stats.lessonsTotal),
              label: 'Of all lessons',
            }}
            title="Lessons done"
            value={`${stats.lessonsCompleted} / ${stats.lessonsTotal}`}
            variant="compact"
          />
        </div>

        <Card className={cardClassName}>
          <CardHeader className={cardHeaderClassName}>
            <CardTitle className={cardTitleClassName}>Daily watch time</CardTitle>
            <CardDescription>Time spent watching each day for the last 30 days.</CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {stats.hasWatchTime ? (
              <DailyWatchChart data={stats.daily} />
            ) : (
              <EmptyChart>{noWatchTime}</EmptyChart>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-8 lg:grid-cols-2">
          <Card className={cardClassName}>
            <CardHeader className={cardHeaderClassName}>
              <CardTitle className={cardTitleClassName}>Activity</CardTitle>
              <CardDescription>Minutes watched per day, by week.</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              {hasRecentActivity ? (
                <ActivityHeatmap data={stats.heatmap} />
              ) : (
                <EmptyChart>
                  {stats.hasWatchTime ? 'Nothing watched in the last 16 weeks.' : noWatchTime}
                </EmptyChart>
              )}
            </CardContent>
          </Card>

          <Card className={cardClassName}>
            <CardHeader className={cardHeaderClassName}>
              <CardTitle className={cardTitleClassName}>Lessons completed</CardTitle>
              <CardDescription>Lessons finished each week.</CardDescription>
            </CardHeader>
            <CardContent className="p-6">
              {hasRecentCompletions ? (
                <CompletionsChart data={stats.completionsByWeek} />
              ) : (
                <EmptyChart>No lessons completed in the last 12 weeks.</EmptyChart>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className={cardClassName}>
          <CardHeader className={cardHeaderClassName}>
            <CardTitle className={cardTitleClassName}>Courses</CardTitle>
            <CardDescription>Watch time and progress for each course.</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  <TableHead>Watched</TableHead>
                  <TableHead>Last 14 days</TableHead>
                  <TableHead className="w-56">Completed</TableHead>
                  <TableHead>Last watched</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {stats.courses.map((course) => (
                  <TableRow key={course.id}>
                    <TableCell className="max-w-xs">
                      <Link
                        className="block truncate font-bold underline-offset-4 hover:underline"
                        href={`/courses/${course.slug}`}
                        title={course.name}
                      >
                        {course.name}
                      </Link>
                      {course.creator ? (
                        <p className="truncate text-xs text-muted-foreground">{course.creator}</p>
                      ) : null}
                    </TableCell>
                    <TableCell className="font-bold">
                      {formatDuration(course.watchedSeconds)}
                    </TableCell>
                    <TableCell>
                      <WatchSparkline minutes={course.recentMinutes} />
                    </TableCell>
                    <TableCell>
                      <div className="space-y-1.5">
                        <Progress
                          className="h-3"
                          value={percent(course.lessonsCompleted, course.lessonsTotal)}
                        />
                        <p className="text-xs text-muted-foreground">
                          {course.lessonsCompleted} / {course.lessonsTotal} lessons
                        </p>
                      </div>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {course.lastWatched ?? 'Never'}
                    </TableCell>
                  </TableRow>
                ))}
                {!stats.courses.length ? (
                  <TableRow>
                    <TableCell colSpan={5}>No courses yet. Scan your library first.</TableCell>
                  </TableRow>
                ) : null}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </section>
    </main>
  )
}
