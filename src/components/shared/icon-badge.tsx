import type { LucideIcon } from 'lucide-react'
import type { ColorKey } from '@/db/schema'
import { cn } from '@/lib/utils'
import { COLOR_VAR } from './icons'

const SIZES = {
  xs: 'size-7 rounded-lg [&_svg]:size-3.5',
  sm: 'size-9 rounded-xl [&_svg]:size-4',
  md: 'size-11 rounded-[14px] [&_svg]:size-5',
  lg: 'size-14 rounded-2xl [&_svg]:size-6',
} as const

/** Tinted rounded square holding an icon in a category colour. */
export function IconBadge({
  icon: Icon,
  color = 'slate',
  size = 'md',
  className,
}: {
  icon: LucideIcon
  color?: ColorKey
  size?: keyof typeof SIZES
  className?: string
}) {
  const c = COLOR_VAR[color]
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center', SIZES[size], className)}
      style={{ color: c, backgroundColor: `color-mix(in oklch, ${c} 14%, transparent)` }}
    >
      <Icon strokeWidth={2} />
    </span>
  )
}
