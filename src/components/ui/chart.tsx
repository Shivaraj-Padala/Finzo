import * as React from 'react'
import { ResponsiveContainer } from 'recharts'
import { cn } from '@/lib/utils'

/** Series configuration; colours become `--color-<key>` CSS variables usable as `fill="var(--color-key)"`. */
export type ChartConfig = Record<string, { label: string; color: string }>

export function ChartContainer({
  config,
  className,
  children,
}: {
  config: ChartConfig
  className?: string
  children: React.ReactElement
}) {
  const style = Object.fromEntries(Object.entries(config).map(([key, v]) => [`--color-${key}`, v.color])) as React.CSSProperties
  return (
    <div
      data-slot="chart"
      style={style}
      className={cn(
        'w-full text-xs select-none',
        '[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground [&_.recharts-cartesian-grid_line]:stroke-border/70',
        "[&_.recharts-curve.recharts-tooltip-cursor]:stroke-border [&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/70 [&_.recharts-dot[stroke='#fff']]:stroke-transparent",
        '[&_.recharts-layer]:outline-hidden [&_.recharts-sector]:outline-hidden [&_.recharts-surface]:outline-hidden [&_.recharts-sector[stroke="#fff"]]:stroke-card',
        className,
      )}
    >
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        {children}
      </ResponsiveContainer>
    </div>
  )
}

interface TooltipEntry {
  name?: string | number
  value?: number | string | ReadonlyArray<number | string>
  color?: string
  fill?: string
  dataKey?: unknown
  payload?: Record<string, unknown>
}

/**
 * Tooltip body. Pass as `content={<ChartTooltipContent … />}`; Recharts injects `active`, `payload` and `label`.
 */
export function ChartTooltipContent({
  active,
  payload,
  label,
  config,
  valueFormatter,
  labelFormatter,
  hideLabel,
}: {
  active?: boolean
  payload?: ReadonlyArray<TooltipEntry>
  label?: string | number
  config?: ChartConfig
  valueFormatter?: (value: number) => string
  labelFormatter?: (label: string, payload: ReadonlyArray<TooltipEntry>) => React.ReactNode
  hideLabel?: boolean
}) {
  if (!active || !payload?.length) return null
  const title = labelFormatter ? labelFormatter(String(label ?? ''), payload) : label
  return (
    <div className="min-w-[9rem] rounded-xl border bg-popover/95 px-3 py-2 text-xs shadow-float backdrop-blur-sm">
      {!hideLabel && title !== undefined && title !== '' && (
        <div className="mb-1.5 font-medium text-foreground">{title}</div>
      )}
      <div className="grid gap-1">
        {payload.map((entry, i) => {
          const key = String(entry.dataKey ?? entry.name ?? i)
          const conf = config?.[key]
          const color = (entry.payload?.fill as string | undefined) ?? entry.color ?? entry.fill ?? conf?.color
          const raw = Array.isArray(entry.value) ? entry.value[0] : entry.value
          const num = typeof raw === 'number' ? raw : Number(raw)
          return (
            <div key={key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-muted-foreground">
                <span className="size-2 shrink-0 rounded-[3px]" style={{ background: color }} />
                {conf?.label ?? entry.name}
              </span>
              <span className="font-semibold tabular-nums text-foreground">
                {valueFormatter && Number.isFinite(num) ? valueFormatter(num) : String(raw ?? '')}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}

export function ChartLegend({ config, className }: { config: ChartConfig; className?: string }) {
  return (
    <div className={cn('flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground', className)}>
      {Object.entries(config).map(([key, v]) => (
        <span key={key} className="flex items-center gap-1.5">
          <span className="size-2 rounded-[3px]" style={{ background: v.color }} />
          {v.label}
        </span>
      ))}
    </div>
  )
}
