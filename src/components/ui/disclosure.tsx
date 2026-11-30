import * as React from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Native, keyboard-accessible progressive disclosure (<details>). Use for optional, rarely-changed content —
 * never for fields that can fail validation, since errors inside a closed section would be hidden.
 */
export function Disclosure({
  summary,
  hint,
  defaultOpen,
  className,
  contentClassName,
  children,
}: {
  summary: React.ReactNode
  /** Short description shown next to the summary while closed. */
  hint?: React.ReactNode
  defaultOpen?: boolean
  className?: string
  contentClassName?: string
  children: React.ReactNode
}) {
  return (
    <details open={defaultOpen} className={cn('group rounded-xl border', className)}>
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-medium select-none hover:bg-accent/50">
        <span className="min-w-0 flex-1">
          {summary}
          {hint && <span className="ml-2 font-normal text-muted-foreground group-open:hidden">{hint}</span>}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
      </summary>
      <div className={cn('grid gap-4 px-3.5 pt-1 pb-3.5', contentClassName)}>{children}</div>
    </details>
  )
}
