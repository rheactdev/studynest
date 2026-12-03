// Days are local calendar dates as YYYY-MM-DD strings. Day math treats them as UTC midnights,
// so it never trips over daylight saving changes.

const dayMs = 24 * 60 * 60 * 1000

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== 'string' || !value || value.length > 64) return false

  try {
    new Intl.DateTimeFormat('en-US', { timeZone: value })
    return true
  } catch {
    return false
  }
}

export function serverTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone
}

// The calendar date of a moment in a time zone.
export function localDay(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? ''

  return `${part('year')}-${part('month')}-${part('day')}`
}

export function addDays(day: string, amount: number) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + amount * dayMs).toISOString().slice(0, 10)
}

// 0 is Monday, 6 is Sunday.
export function weekdayIndex(day: string) {
  return (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7
}

// The Monday on or before a day.
export function weekStart(day: string) {
  return addDays(day, -weekdayIndex(day))
}

// Every day from start to end, both included.
export function dayRange(start: string, end: string) {
  const days: string[] = []
  for (let day = start; day <= end; day = addDays(day, 1)) days.push(day)
  return days
}
