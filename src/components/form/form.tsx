import * as React from 'react'
import { createFormHook, createFormHookContexts } from '@tanstack/react-form'
import { Loader2 } from 'lucide-react'
import { Button, type ButtonProps } from '@/components/ui/button'
import { Input, Textarea } from '@/components/ui/input'
import { Label, Switch } from '@/components/ui/misc'
import { Segmented, type SegmentedOption } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useMoney } from '@/features/data/ref-data'
import { cn } from '@/lib/utils'

export const { fieldContext, formContext, useFieldContext, useFormContext } = createFormHookContexts()

function firstError(errors: readonly unknown[]): string | undefined {
  for (const e of errors) {
    if (!e) continue
    if (typeof e === 'string') return e
    if (typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
      return (e as { message: string }).message
    }
  }
  return undefined
}

function useFieldError() {
  const field = useFieldContext<unknown>()
  const { isTouched, errors } = field.state.meta
  return isTouched ? firstError(errors) : undefined
}

export function FieldShell({
  label,
  description,
  error,
  htmlFor,
  className,
  children,
}: {
  label?: React.ReactNode
  description?: React.ReactNode
  error?: string
  htmlFor?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      {label && <Label htmlFor={htmlFor}>{label}</Label>}
      {children}
      {error ? (
        <p role="alert" className="text-[12.5px] font-medium text-destructive">
          {error}
        </p>
      ) : description ? (
        <p className="text-[12.5px] text-muted-foreground">{description}</p>
      ) : null}
    </div>
  )
}

interface BaseFieldProps {
  label?: React.ReactNode
  description?: React.ReactNode
  className?: string
}

function TextField({
  label,
  description,
  className,
  ...inputProps
}: BaseFieldProps & Omit<React.ComponentProps<'input'>, 'value' | 'onChange' | 'onBlur' | 'name' | 'className'>) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const id = React.useId()
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <Input
        id={id}
        name={field.name}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={!!error || undefined}
        {...inputProps}
      />
    </FieldShell>
  )
}

function AmountField({
  label,
  description,
  className,
  placeholder = '0',
  autoFocus,
}: BaseFieldProps & { placeholder?: string; autoFocus?: boolean }) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const money = useMoney()
  const id = React.useId()
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground">
          {money.symbol}
        </span>
        <Input
          id={id}
          name={field.name}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          autoFocus={autoFocus}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value.replace(/[^\d.,]/g, ''))}
          onBlur={field.handleBlur}
          aria-invalid={!!error || undefined}
          className="pl-[calc(0.875rem+var(--sym-w,1ch)+0.5rem)] font-medium tabular-nums"
          style={{ '--sym-w': `${money.symbol.length}ch` } as React.CSSProperties}
        />
      </div>
    </FieldShell>
  )
}

function IntegerField({
  label,
  description,
  className,
  placeholder,
  suffix,
}: BaseFieldProps & { placeholder?: string; suffix?: string }) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const id = React.useId()
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <div className="relative">
        <Input
          id={id}
          name={field.name}
          inputMode="numeric"
          autoComplete="off"
          placeholder={placeholder}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value.replace(/[^\d]/g, ''))}
          onBlur={field.handleBlur}
          aria-invalid={!!error || undefined}
          className={cn('tabular-nums', suffix && 'pr-16')}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </FieldShell>
  )
}

function DecimalField({
  label,
  description,
  className,
  placeholder,
  suffix,
}: BaseFieldProps & { placeholder?: string; suffix?: string }) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const id = React.useId()
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <div className="relative">
        <Input
          id={id}
          name={field.name}
          inputMode="decimal"
          autoComplete="off"
          placeholder={placeholder}
          value={field.state.value}
          onChange={(e) => field.handleChange(e.target.value.replace(/[^\d.]/g, ''))}
          onBlur={field.handleBlur}
          aria-invalid={!!error || undefined}
          className={cn('tabular-nums', suffix && 'pr-12')}
        />
        {suffix && (
          <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-muted-foreground">
            {suffix}
          </span>
        )}
      </div>
    </FieldShell>
  )
}

function TextareaField({
  label,
  description,
  className,
  placeholder,
  rows = 3,
}: BaseFieldProps & { placeholder?: string; rows?: number }) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const id = React.useId()
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <Textarea
        id={id}
        name={field.name}
        rows={rows}
        placeholder={placeholder}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={!!error || undefined}
      />
    </FieldShell>
  )
}

export interface SelectOption {
  value: string
  label: React.ReactNode
  icon?: React.ReactNode
}

const NONE = '__none__'

function SelectField({
  label,
  description,
  className,
  placeholder = 'Select…',
  options,
  noneLabel,
}: BaseFieldProps & {
  placeholder?: string
  options: readonly SelectOption[]
  /** If set, shows a "none" option that maps to an empty string. */
  noneLabel?: string
}) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const id = React.useId()
  const value = field.state.value || (noneLabel ? NONE : '')
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <Select
        value={value || undefined}
        onValueChange={(v) => {
          field.handleChange(v === NONE ? '' : v)
          field.handleBlur()
        }}
      >
        <SelectTrigger id={id} aria-invalid={!!error || undefined}>
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {noneLabel && (
            <SelectItem value={NONE}>
              <span className="text-muted-foreground">{noneLabel}</span>
            </SelectItem>
          )}
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.icon}
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </FieldShell>
  )
}

function DateField({
  label,
  description,
  className,
  min,
  max,
  type = 'date',
}: BaseFieldProps & { min?: string; max?: string; type?: 'date' | 'time' }) {
  const field = useFieldContext<string>()
  const error = useFieldError()
  const id = React.useId()
  return (
    <FieldShell label={label} description={description} error={error} htmlFor={id} className={className}>
      <Input
        id={id}
        type={type}
        name={field.name}
        min={min}
        max={max}
        value={field.state.value}
        onChange={(e) => field.handleChange(e.target.value)}
        onBlur={field.handleBlur}
        aria-invalid={!!error || undefined}
        className="appearance-none tabular-nums"
      />
    </FieldShell>
  )
}

function SwitchField({ label, description, className }: BaseFieldProps) {
  const field = useFieldContext<boolean>()
  const id = React.useId()
  return (
    <div className={cn('flex items-center justify-between gap-4 rounded-xl border bg-surface/50 px-3.5 py-3', className)}>
      <div className="grid gap-0.5">
        <Label htmlFor={id}>{label}</Label>
        {description && <p className="text-[12.5px] text-muted-foreground">{description}</p>}
      </div>
      <Switch id={id} checked={field.state.value} onCheckedChange={(v) => field.handleChange(v)} />
    </div>
  )
}

function SegmentedField<T extends string>({
  label,
  description,
  className,
  options,
}: BaseFieldProps & { options: readonly SegmentedOption<T>[] }) {
  const field = useFieldContext<T>()
  return (
    <FieldShell label={label} description={description} className={className}>
      <Segmented value={field.state.value} onValueChange={(v) => field.handleChange(v)} options={options} />
    </FieldShell>
  )
}

function SubmitButton({ children, className, ...props }: Omit<ButtonProps, 'type'>) {
  const form = useFormContext()
  return (
    <form.Subscribe selector={(s) => s.isSubmitting}>
      {(isSubmitting) => (
        <Button type="submit" disabled={isSubmitting} className={cn('flex-1', className)} {...props}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {children}
        </Button>
      )}
    </form.Subscribe>
  )
}

export const { useAppForm, withForm } = createFormHook({
  fieldContext,
  formContext,
  fieldComponents: {
    TextField,
    AmountField,
    IntegerField,
    DecimalField,
    TextareaField,
    SelectField,
    DateField,
    SwitchField,
    SegmentedField,
  },
  formComponents: { SubmitButton },
})

/** Prevents default and submits — use as <form onSubmit={submitHandler(form)}>. */
export function submitHandler(form: { handleSubmit: () => Promise<void> }) {
  return (e: React.FormEvent) => {
    e.preventDefault()
    e.stopPropagation()
    void form.handleSubmit()
  }
}
