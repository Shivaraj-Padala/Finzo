import { cn } from '@/lib/utils'

/** Finzo mark: an ascending stack in a rounded tile. */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn('size-9 shrink-0', className)} aria-hidden>
      <defs>
        <linearGradient id="finzo-logo-bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5b6cf5" />
          <stop offset="1" stopColor="#3a4bd8" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill="url(#finzo-logo-bg)" />
      <rect x="16" y="35" width="8" height="13" rx="4" fill="#fff" fillOpacity="0.55" />
      <rect x="28" y="26" width="8" height="22" rx="4" fill="#fff" fillOpacity="0.8" />
      <rect x="40" y="16" width="8" height="32" rx="4" fill="#fff" />
    </svg>
  )
}
