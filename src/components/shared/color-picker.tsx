import { COLOR_KEYS, type ColorKey } from '@/db/schema'
import { Label } from '@/components/ui/misc'
import { cn } from '@/lib/utils'
import { COLOR_VAR } from './icons'

export function ColorPicker({ value, onChange }: { value: ColorKey; onChange: (c: ColorKey) => void }) {
  return (
    <div className="grid gap-1.5">
      <Label>Colour</Label>
      <div className="flex flex-wrap gap-2">
        {COLOR_KEYS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={value === c}
            onClick={() => onChange(c)}
            className={cn('size-8 rounded-full ring-2 ring-transparent ring-offset-2 ring-offset-card transition', value === c && 'ring-foreground/70')}
            style={{ background: COLOR_VAR[c] }}
          />
        ))}
      </div>
    </div>
  )
}
