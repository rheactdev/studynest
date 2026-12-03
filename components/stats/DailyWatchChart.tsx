'use client'

import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'

import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart'
import type { DailyChartData } from '@/lib/server/stats'
import { formatDuration } from '@/lib/utils'

type DailyWatchChartProps = {
  data: DailyChartData
}

// The most-watched course gets the accent color, like the sidebar's current items.
const seriesColors = [
  'hsl(var(--accent))',
  'hsl(var(--info))',
  'hsl(var(--success))',
  'hsl(var(--warning))',
  'hsl(var(--secondary))',
  'hsl(var(--muted-foreground))',
]

// Minutes watched per day, stacked by course.
export function DailyWatchChart({ data }: DailyWatchChartProps) {
  const config: ChartConfig = Object.fromEntries(
    data.series.map((series, index) => [
      series.key,
      {
        // Course names can be very long, so the legend and tooltip cut them to one line.
        label: (
          <span className="inline-block max-w-64 truncate align-bottom" title={series.label}>
            {series.label}
          </span>
        ),
        color: seriesColors[index % seriesColors.length],
      },
    ]),
  )

  return (
    <ChartContainer
      aria-label="Minutes watched per day for the last 30 days, by course"
      className="aspect-auto h-80 w-full"
      config={config}
      variant="minimal"
    >
      <BarChart accessibilityLayer data={data.rows} margin={{ left: 0, right: 8, top: 8 }}>
        <CartesianGrid strokeDasharray="4 4" vertical={false} />
        <XAxis
          axisLine={false}
          dataKey="label"
          interval="preserveStartEnd"
          minTickGap={24}
          tickLine={false}
          tickMargin={8}
        />
        <YAxis
          allowDecimals={false}
          axisLine={false}
          tickFormatter={(minutes: number) => formatDuration(minutes * 60)}
          tickLine={false}
          width={48}
        />
        <ChartTooltip
          content={
            <ChartTooltipContent
              formatter={(value, name) =>
                Number(value) > 0 ? (
                  <div className="flex w-full items-center justify-between gap-4">
                    <span>{config[String(name)]?.label ?? String(name)}</span>
                    <span className="font-bold">{formatDuration(Number(value) * 60)}</span>
                  </div>
                ) : null
              }
            />
          }
          cursor={{ fill: 'hsl(var(--muted))' }}
        />
        <ChartLegend content={<ChartLegendContent />} />
        {data.series.map((series) => (
          <Bar
            dataKey={series.key}
            fill={`var(--color-${series.key})`}
            key={series.key}
            stackId="watch"
          />
        ))}
      </BarChart>
    </ChartContainer>
  )
}
