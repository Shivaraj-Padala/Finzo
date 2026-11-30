import { cn } from '@/lib/utils'

/**
 * Finzo mark: a coin cut on a rising line — what you keep (white) above what you spend (grey).
 * Keep in sync with public/favicon.svg (the PWA icons are generated from the same geometry).
 */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9 shrink-0', className)} aria-hidden>
      {/* Ink tile; lifts to graphite on dark surfaces so the mark never disappears. */}
      <rect width="64" height="64" rx="15" className="fill-[#101217] dark:fill-[#272a33]" />
      <path
        transform="translate(-0.9 -1.56)"
        d="M45.42 24.25A15.5 15.5 0 0 0 18.58 39.75Z"
        fill="#fff"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        transform="translate(0.9 1.56)"
        d="M45.42 24.25A15.5 15.5 0 0 1 18.58 39.75Z"
        fill="#7c8190"
        stroke="#7c8190"
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Mark + wordmark lockup. */
export function Wordmark({ className, collapsed = false }: { className?: string; collapsed?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <Logo className="size-9" />
      {!collapsed && <span className="text-[22px] leading-none font-bold tracking-[-0.04em]">finzo</span>}
      <span className="sr-only">Finzo</span>
    </span>
  )
}
