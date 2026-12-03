'use client'

import { Sparkline } from '@/components/ui/sparkline'

type WatchSparklineProps = {
  minutes: number[]
}

// A course's minutes per day over the last two weeks.
export function WatchSparkline({ minutes }: WatchSparklineProps) {
  return (
    <Sparkline
      ariaLabel={`Minutes watched per day, last ${minutes.length} days`}
      color="hsl(var(--accent))"
      data={minutes}
      height={28}
      type="bar"
      width={112}
    />
  )
}
