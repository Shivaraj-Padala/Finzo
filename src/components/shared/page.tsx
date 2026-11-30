import * as React from 'react'
import { useRouter } from '@tanstack/react-router'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { addMonthKey, currentMonthKey, formatMonth } from '@/lib/dates'
import { cn } from '@/lib/utils'

/** Page wrapper with consistent horizontal rhythm and bottom clearance for the mobile nav/FAB. */
export function Page({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-6xl px-4 pb-32 animate-in fade-in-0 slide-in-from-bottom-1 duration-300 sm:px-6 lg:px-8 lg:pb-12',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
  back,
  className,
}: {
  title: React.ReactNode
  subtitle?: React.ReactNode
  actions?: React.ReactNode
  /** Show a back button (uses history, falls back to `back` path). */
  back?: string
  className?: string
}) {
  const router = useRouter()
  return (
    <header className={cn('pt-safe', className)}>
      <div className="flex min-h-16 items-end justify-between gap-3 pt-4 pb-4 lg:pt-8 lg:pb-6">
        <div className="flex min-w-0 items-center gap-1.5">
          {back && (
            <Button
              variant="ghost"
              size="icon"
              className="-ml-2.5 shrink-0 rounded-full"
              aria-label="Go back"
              onClick={() => {
                if (window.history.length > 1) router.history.back()
                else void router.navigate({ to: back })
              }}
            >
              <ChevronLeft className="size-6" />
            </Button>
          )}
          <div className="min-w-0">
            {subtitle && <p className="truncate text-[13px] font-medium text-muted-foreground">{subtitle}</p>}
            <h1 className="truncate text-[26px] leading-tight font-bold tracking-tight lg:text-3xl">{title}</h1>
          </div>
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
      </div>
    </header>
  )
}

export function MonthSwitcher({
  value,
  onChange,
  className,
  max = currentMonthKey(),
}: {
  value: string
  onChange: (key: string) => void
  className?: string
  /** Latest selectable month (defaults to current). Pass null for unlimited. */
  max?: string | null
}) {
  const atMax = max != null && value >= max
  return (
    <div className={cn('flex items-center gap-0.5 rounded-xl border bg-card p-0.5 shadow-xs', className)}>
      <Button variant="ghost" size="icon-sm" aria-label="Previous month" onClick={() => onChange(addMonthKey(value, -1))}>
        <ChevronLeft />
      </Button>
      <span className="min-w-[6.5rem] text-center text-[13px] font-semibold tabular-nums">{formatMonth(value, 'short')}</span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next month"
        disabled={atMax}
        onClick={() => onChange(addMonthKey(value, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
  )
}

export function SectionTitle({
  title,
  action,
  className,
}: {
  title: React.ReactNode
  action?: React.ReactNode
  className?: string
}) {
  return (
    <div className={cn('mb-2.5 flex items-center justify-between gap-2 px-1', className)}>
      <h2 className="text-[13px] font-semibold tracking-wide text-muted-foreground uppercase">{title}</h2>
      {action}
    </div>
  )
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
  compact,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'gap-2 px-4 py-8' : 'gap-3 px-6 py-14',
        className,
      )}
    >
      <div
        className={cn(
          'flex items-center justify-center rounded-2xl bg-primary-soft text-primary',
          compact ? 'size-11' : 'size-14',
        )}
      >
        <Icon className={compact ? 'size-5' : 'size-6'} strokeWidth={1.8} />
      </div>
      <div className="max-w-xs space-y-1">
        <p className="font-semibold">{title}</p>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-1">{action}</div>}
    </div>
  )
}

/** Row with a label and value, used in detail views. */
export function DetailRow({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('flex items-start justify-between gap-4 py-3', className)}>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className="text-right text-sm font-medium">{children}</span>
    </div>
  )
}
