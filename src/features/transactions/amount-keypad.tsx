import { Delete } from 'lucide-react'
import { cn } from '@/lib/utils'

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'back'] as const

/** Applies a keypad press to an amount string, enforcing at most 2 decimals and 9 integer digits. */
export function applyAmountKey(current: string, key: string): string {
  if (key === 'back') return current.slice(0, -1)
  if (key === '.') {
    if (current.includes('.')) return current
    return current === '' ? '0.' : `${current}.`
  }
  const [int, dec] = current.split('.')
  if (dec !== undefined) return dec.length >= 2 ? current : current + key
  if (int.length >= 9) return current
  if (current === '0') return key
  return current + key
}

/** Groups the integer part for display while preserving what the user is typing ("1,250." / "1,250.5"). */
export function formatAmountDisplay(raw: string, groupInt: (n: number) => string): string {
  if (!raw) return '0'
  const [int, dec] = raw.split('.')
  const grouped = groupInt(Number(int || '0'))
  return dec === undefined ? grouped : `${grouped}.${dec}`
}

export function AmountKeypad({ onKey, className }: { onKey: (key: string) => void; className?: string }) {
  return (
    <div className={cn('grid grid-cols-3 gap-1.5', className)}>
      {KEYS.map((k) => (
        <button
          key={k}
          type="button"
          aria-label={k === 'back' ? 'Delete' : k === '.' ? 'Decimal point' : k}
          onClick={() => {
            onKey(k)
            if ('vibrate' in navigator) navigator.vibrate?.(4)
          }}
          className="flex h-[52px] items-center justify-center rounded-2xl bg-muted/60 text-[22px] font-medium tabular-nums transition-[background-color,transform] duration-100 select-none active:scale-95 active:bg-accent dark:bg-muted/50"
        >
          {k === 'back' ? <Delete className="size-6" strokeWidth={1.8} /> : k}
        </button>
      ))}
    </div>
  )
}
