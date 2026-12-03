'use client'

import { HeatmapChart } from '@/components/ui/heatmap-chart'
import type { HeatmapData } from '@/lib/server/stats'

type ActivityHeatmapProps = {
  data: HeatmapData
}

// Minutes watched per day, one row per week.
export function ActivityHeatmap({ data }: ActivityHeatmapProps) {
  return (
    <HeatmapChart
      ariaLabel="Minutes watched per day"
      cellSize={22}
      // Center the grid, which is only as wide as its cells.
      className="[&>div]:mx-auto"
      colorHigh="hsl(var(--accent))"
      colorLow="hsl(var(--muted))"
      cols={data.cols}
      data={data.cells}
      rows={data.rows}
    />
  )
}
