'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import { ChartContainer, ChartTooltip, ChartTooltipContent } from '@/components/ui/chart'

type CompletionsChartProps = {
  data: { week: string; label: string; lessons: number }[]
}

const config = { lessons: { label: 'Lessons', color: 'hsl(var(--success))' } }

// Lessons completed per week.
export function CompletionsChart({ data }: CompletionsChartProps) {
  return (
    <ChartContainer
      aria-label="Lessons completed per week for the last 12 weeks"
      className="aspect-auto h-64 w-full"
      config={config}
      variant="minimal"
    >
      <BarChart accessibilityLayer data={data} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid strokeDasharray="4 4" vertical={false} />
        <XAxis axisLine={false} dataKey="label" tickLine={false} tickMargin={8} />
        <YAxis allowDecimals={false} axisLine={false} tickLine={false} width={32} />
        <ChartTooltip
          content={<ChartTooltipContent labelFormatter={(label) => `Week of ${String(label)}`} />}
          cursor={{ fill: 'hsl(var(--muted))' }}
        />
        <Bar dataKey="lessons" fill="var(--color-lessons)" />
      </BarChart>
    </ChartContainer>
  )
}
