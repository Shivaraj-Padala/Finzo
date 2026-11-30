import * as React from 'react'
import { useSelector } from '@tanstack/react-form'
import { Select as SelectPrimitive } from 'radix-ui'
import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, CalendarDays, ChevronDown, LayoutGrid, NotebookPen, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { FieldShell, submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString } from '@/components/form/validators'
import { IconBadge } from '@/components/shared/icon-badge'
import { ACCOUNT_TYPE_ICONS, PAYMENT_METHOD_ICONS, getIcon } from '@/components/shared/icons'
import { Input, Textarea } from '@/components/ui/input'
import { Label } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { SelectContent, SelectItem } from '@/components/ui/select'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { TRANSACTION_TYPES, type Account, type Category, type Transaction, type TransactionType } from '@/db/schema'
import { useRefData } from '@/features/data/ref-data'
import { useRecentTransactions } from '@/features/data/queries'
import { formatRelativeDay, toISODate } from '@/lib/dates'
import { useIsCoarsePointer } from '@/lib/use-media-query'
import { amountToInput, cn, parseAmount } from '@/lib/utils'
import { AmountKeypad, applyAmountKey, formatAmountDisplay } from './amount-keypad'
import { createTransaction, deleteTransaction, updateTransaction, type TransactionInput } from './api'

// ---------------------------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------------------------

export interface TransactionSheetOptions {
  mode?: 'create' | 'edit' | 'duplicate'
  type?: TransactionType
  transaction?: Transaction
  preset?: Partial<Pick<Transaction, 'amount' | 'title' | 'categoryId' | 'accountId' | 'toAccountId' | 'paymentMethodId' | 'notes'>>
}

interface TransactionSheetContextValue {
  openTransaction: (options?: TransactionSheetOptions) => void
}

const TransactionSheetContext = React.createContext<TransactionSheetContextValue | null>(null)

export function TransactionSheetProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = React.useState<{ open: boolean; options: TransactionSheetOptions; key: number }>({
    open: false,
    options: {},
    key: 0,
  })
  const openTransaction = React.useCallback((options: TransactionSheetOptions = {}) => {
    setState((s) => ({ open: true, options, key: s.key + 1 }))
  }, [])
  const close = React.useCallback(() => setState((s) => ({ ...s, open: false })), [])

  return (
    <TransactionSheetContext value={{ openTransaction }}>
      {children}
      <Sheet open={state.open} onOpenChange={(open) => setState((s) => ({ ...s, open }))}>
        <SheetContent aria-describedby={undefined} className="sm:max-w-md">
          <TransactionForm key={state.key} options={state.options} onDone={close} />
        </SheetContent>
      </Sheet>
    </TransactionSheetContext>
  )
}

export function useTransactionSheet() {
  const ctx = React.use(TransactionSheetContext)
  if (!ctx) throw new Error('useTransactionSheet must be used within TransactionSheetProvider')
  return ctx
}

// ---------------------------------------------------------------------------------------------
// Form model
// ---------------------------------------------------------------------------------------------

const txFormSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    amount: amountString(),
    title: z.string().max(80, 'Keep it under 80 characters'),
    categoryId: z.string(),
    date: dateString,
    time: z.string(),
    paymentMethodId: z.string(),
    accountId: z.string(),
    toAccountId: z.string(),
    notes: z.string().max(500, 'Notes are limited to 500 characters'),
    tagsText: z.string(),
  })
  .superRefine((v, ctx) => {
    if (v.type !== 'transfer' && !v.categoryId) {
      ctx.addIssue({ code: 'custom', path: ['categoryId'], message: 'Choose a category' })
    }
    if (v.type === 'transfer') {
      if (!v.accountId) ctx.addIssue({ code: 'custom', path: ['accountId'], message: 'Choose where the money comes from' })
      if (!v.toAccountId) ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Choose where the money goes' })
      if (v.accountId && v.accountId === v.toAccountId) {
        ctx.addIssue({ code: 'custom', path: ['toAccountId'], message: 'Pick two different accounts' })
      }
    }
  })

type TxFormValues = z.input<typeof txFormSchema>

const DEFAULTS_KEY = 'finzo-tx-defaults'
type RememberedDefaults = Partial<Record<TransactionType, { paymentMethodId: string; accountId: string }>>

function readDefaults(): RememberedDefaults {
  try {
    return JSON.parse(localStorage.getItem(DEFAULTS_KEY) ?? '{}') as RememberedDefaults
  } catch {
    return {}
  }
}

function rememberDefaults(type: TransactionType, paymentMethodId: string, accountId: string) {
  try {
    localStorage.setItem(DEFAULTS_KEY, JSON.stringify({ ...readDefaults(), [type]: { paymentMethodId, accountId } }))
  } catch {
    // ignore
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

function initialValues(options: TransactionSheetOptions): TxFormValues {
  const base = options.transaction
  const type = base?.type ?? options.type ?? 'expense'
  const now = new Date()
  const keepDate = options.mode === 'edit' && base
  const remembered = readDefaults()[type]
  const p = options.preset ?? {}
  return {
    type,
    amount: amountToInput(p.amount ?? base?.amount),
    title: p.title ?? base?.title ?? '',
    categoryId: p.categoryId ?? base?.categoryId ?? '',
    date: keepDate ? base.date.slice(0, 10) : toISODate(now),
    time: keepDate ? base.date.slice(11, 16) : `${pad(now.getHours())}:${pad(now.getMinutes())}`,
    paymentMethodId: p.paymentMethodId ?? base?.paymentMethodId ?? remembered?.paymentMethodId ?? (type === 'income' ? 'pm-bank' : 'pm-upi'),
    accountId: p.accountId ?? base?.accountId ?? remembered?.accountId ?? '',
    toAccountId: p.toAccountId ?? base?.toAccountId ?? '',
    notes: p.notes ?? base?.notes ?? '',
    tagsText: base?.tags.join(', ') ?? '',
  }
}

const parseTags = (text: string) =>
  Array.from(new Set(text.split(',').map((t) => t.trim().replace(/^#/, '')).filter(Boolean))).slice(0, 10)

/** Payment method implied by an account type. */
const METHOD_FOR_ACCOUNT: Partial<Record<Account['type'], string>> = {
  cash: 'pm-cash',
  credit_card: 'pm-credit',
  debit_card: 'pm-debit',
  upi: 'pm-upi',
}

const TYPE_META: Record<TransactionType, { label: string; noun: string; className: string }> = {
  expense: { label: 'Expense', noun: 'Expense', className: 'text-expense' },
  income: { label: 'Income', noun: 'Income', className: 'text-income' },
  transfer: { label: 'Transfer', noun: 'Transfer', className: 'text-info' },
}

// ---------------------------------------------------------------------------------------------
// Form component
// ---------------------------------------------------------------------------------------------

function TransactionForm({ options, onDone }: { options: TransactionSheetOptions; onDone: () => void }) {
  const { categories, accounts, paymentMethods, accountMap, categoryMap, paymentMethodMap, money } = useRefData()
  const coarse = useIsCoarsePointer()
  const isEdit = options.mode === 'edit' && !!options.transaction
  const recent = useRecentTransactions(250)
  const [showAllCategories, setShowAllCategories] = React.useState(false)
  const [showDetails, setShowDetails] = React.useState(
    () => !!(options.transaction?.notes || options.transaction?.tags.length),
  )

  const form = useAppForm({
    defaultValues: initialValues(options),
    validators: { onChange: txFormSchema },
    onSubmit: async ({ value }) => {
      const amount = parseAmount(value.amount)
      const isTransfer = value.type === 'transfer'
      const toAcc = accountMap.get(value.toAccountId)
      const fallbackTitle = isTransfer
        ? `Transfer${toAcc ? ` to ${toAcc.name}` : ''}`
        : (categoryMap.get(value.categoryId)?.name ?? TYPE_META[value.type].noun)
      const input: TransactionInput = {
        type: value.type,
        amount,
        title: value.title.trim() || fallbackTitle,
        categoryId: isTransfer ? null : value.categoryId || null,
        date: `${value.date}T${value.time || '12:00'}`,
        paymentMethodId: value.paymentMethodId || null,
        accountId: value.accountId || null,
        toAccountId: isTransfer ? value.toAccountId || null : null,
        notes: value.notes.trim(),
        tags: parseTags(value.tagsText),
      }
      rememberDefaults(value.type, value.paymentMethodId, value.accountId)
      if (isEdit && options.transaction) {
        await updateTransaction(options.transaction.id, input)
        toast.success('Transaction updated')
      } else {
        const tx = await createTransaction(input)
        toast.success(`${TYPE_META[value.type].noun} of ${money.format(amount)} saved`, {
          action: { label: 'Undo', onClick: () => void deleteTransaction(tx.id) },
        })
      }
      onDone()
    },
  })

  const type = useSelector(form.store, (s) => s.values.type)
  const amountRaw = useSelector(form.store, (s) => s.values.amount)
  const meta = TYPE_META[type]

  const activeAccounts = accounts.filter((a) => !a.archived || a.id === options.transaction?.accountId)
  const activeMethods = paymentMethods.filter((m) => !m.archived || m.id === options.transaction?.paymentMethodId)

  // Categories of the current kind, most-used first.
  const usage = new Map<string, number>()
  for (const t of recent ?? []) if (t.categoryId) usage.set(t.categoryId, (usage.get(t.categoryId) ?? 0) + 1)
  const kindCategories = categories
    .filter((c) => c.kind === (type === 'income' ? 'income' : 'expense') && !c.archived)
    .sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || a.order - b.order)

  const onAccountChange = (accountId: string) => {
    form.setFieldValue('accountId', accountId)
    const acc = accountMap.get(accountId)
    const implied = acc ? METHOD_FOR_ACCOUNT[acc.type] : undefined
    if (implied && paymentMethodMap.has(implied)) form.setFieldValue('paymentMethodId', implied)
  }

  const onMethodChange = (methodId: string) => {
    form.setFieldValue('paymentMethodId', methodId)
    const method = paymentMethodMap.get(methodId)
    if (!method) return
    const currentAcc = accountMap.get(form.getFieldValue('accountId'))
    if (method.kind === 'cash') {
      const cash = activeAccounts.find((a) => a.type === 'cash')
      if (cash) form.setFieldValue('accountId', cash.id)
    } else if (method.kind === 'credit_card' && currentAcc?.type !== 'credit_card') {
      const cards = activeAccounts.filter((a) => a.type === 'credit_card')
      form.setFieldValue('accountId', cards.length === 1 ? cards[0].id : '')
    } else if (currentAcc?.type === 'cash' || (currentAcc?.type === 'credit_card' && method.kind !== 'credit_card')) {
      form.setFieldValue('accountId', '')
    }
  }

  const accountOptions = activeAccounts.map((a) => ({ value: a.id, label: accountLabel(a), icon: ACCOUNT_TYPE_ICONS[a.type] }))
  const methodOptions = activeMethods.map((m) => ({ value: m.id, label: m.name, icon: PAYMENT_METHOD_ICONS[m.kind] }))

  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader className="pb-1">
        <SheetTitle className="sr-only">{isEdit ? 'Edit transaction' : `Add ${meta.label.toLowerCase()}`}</SheetTitle>
        <form.Field name="type">
          {(field) => (
            <Segmented
              aria-label="Transaction type"
              value={field.state.value}
              onValueChange={(v) => {
                field.handleChange(v)
                const cat = categoryMap.get(form.getFieldValue('categoryId'))
                const wantKind = v === 'income' ? 'income' : 'expense'
                if (v === 'transfer' || (cat && cat.kind !== wantKind)) form.setFieldValue('categoryId', '')
                if (v === 'transfer' && !form.getFieldValue('paymentMethodId')) form.setFieldValue('paymentMethodId', 'pm-bank')
                setShowAllCategories(false)
              }}
              options={[
                { value: 'expense', label: 'Expense', icon: ArrowUpRight, activeClassName: 'text-expense' },
                { value: 'income', label: 'Income', icon: ArrowDownLeft, activeClassName: 'text-income' },
                { value: 'transfer', label: 'Transfer', icon: ArrowLeftRight, activeClassName: 'text-info' },
              ]}
            />
          )}
        </form.Field>
      </SheetHeader>

      <SheetBody className="space-y-4 pb-3">
        {/* Amount */}
        <form.Field name="amount">
          {(field) => {
            const error = field.state.meta.isTouched ? fieldError(field.state.meta.errors) : undefined
            return (
              <div className="flex flex-col items-center pt-2 pb-1">
                <div className={cn('flex max-w-full items-baseline justify-center gap-1.5 font-semibold tracking-tight', meta.className)}>
                  <span className="text-[28px] opacity-60">{money.symbol}</span>
                  {coarse ? (
                    <output aria-label="Amount" className="truncate text-[52px] leading-none tabular-nums">
                      {formatAmountDisplay(amountRaw, money.number)}
                    </output>
                  ) : (
                    <input
                      aria-label="Amount"
                      autoFocus
                      inputMode="decimal"
                      autoComplete="off"
                      placeholder="0"
                      value={field.state.value}
                      onChange={(e) => field.handleChange(e.target.value.replace(/[^\d.]/g, ''))}
                      onBlur={field.handleBlur}
                      className="w-[min(100%,11ch)] bg-transparent text-center text-[52px] leading-none tabular-nums outline-none placeholder:text-current placeholder:opacity-40"
                      style={{ width: `${Math.max(1, field.state.value.length) + 0.6}ch` }}
                    />
                  )}
                </div>
                <p className={cn('mt-2 h-4 text-[12.5px] font-medium', error ? 'text-destructive' : 'text-transparent')}>
                  {error ?? '.'}
                </p>
              </div>
            )
          }}
        </form.Field>

        {/* Title */}
        <form.Field name="title">
          {(field) => (
            <Input
              aria-label="Description"
              placeholder={type === 'income' ? 'Source, e.g. November salary' : type === 'transfer' ? 'Note, e.g. Card bill' : 'What was it for?'}
              value={field.state.value}
              maxLength={80}
              onChange={(e) => field.handleChange(e.target.value)}
              onBlur={field.handleBlur}
              enterKeyHint="done"
              className="h-12 rounded-2xl bg-surface/60 text-center"
            />
          )}
        </form.Field>

        {/* Category picker or transfer accounts */}
        {type !== 'transfer' ? (
          <form.Field name="categoryId">
            {(field) => {
              const error = field.state.meta.isTouched ? fieldError(field.state.meta.errors) : undefined
              return (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Category</Label>
                    <button
                      type="button"
                      onClick={() => setShowAllCategories((v) => !v)}
                      className="flex items-center gap-1 rounded-lg px-2 py-1 text-[12.5px] font-medium text-primary hover:bg-primary-soft"
                    >
                      <LayoutGrid className="size-3.5" />
                      {showAllCategories ? 'Show less' : 'All'}
                    </button>
                  </div>
                  <CategoryChooser
                    categories={kindCategories}
                    value={field.state.value}
                    grid={showAllCategories}
                    onChange={(id) => {
                      field.handleChange(id)
                      field.handleBlur()
                    }}
                  />
                  {error && <p className="text-[12.5px] font-medium text-destructive">{error}</p>}
                </div>
              )
            }}
          </form.Field>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <form.AppField name="accountId">
              {(field) => (
                <field.SelectField label="From" placeholder="Account" options={accountOptions.map(withIcon)} />
              )}
            </form.AppField>
            <form.AppField name="toAccountId">
              {(field) => <field.SelectField label="To" placeholder="Account" options={accountOptions.map(withIcon)} />}
            </form.AppField>
          </div>
        )}

        {/* Date / method / account chips */}
        <div className="flex flex-wrap gap-2">
          <form.Field name="date">
            {(field) => (
              <label className={chipClass}>
                <CalendarDays className="size-4 text-muted-foreground" />
                {formatRelativeDay(field.state.value || toISODate(new Date()))}
                <input
                  type="date"
                  aria-label="Date"
                  value={field.state.value}
                  onChange={(e) => e.target.value && field.handleChange(e.target.value)}
                  onClick={(e) => {
                    try {
                      e.currentTarget.showPicker?.()
                    } catch {
                      // not supported
                    }
                  }}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
              </label>
            )}
          </form.Field>

          <form.Field name="paymentMethodId">
            {(field) => (
              <ChipSelect
                ariaLabel="Payment method"
                value={field.state.value}
                placeholder="Method"
                fallbackIcon={Wallet}
                options={methodOptions}
                onChange={onMethodChange}
              />
            )}
          </form.Field>

          {type !== 'transfer' && (
            <form.Field name="accountId">
              {(field) => (
                <ChipSelect
                  ariaLabel="Account"
                  value={field.state.value}
                  placeholder="Account"
                  fallbackIcon={Wallet}
                  options={accountOptions}
                  onChange={onAccountChange}
                  allowNone="No account"
                />
              )}
            </form.Field>
          )}

          <button
            type="button"
            className={cn(chipClass, showDetails && 'border-primary/40 bg-primary-soft text-primary')}
            onClick={() => setShowDetails((v) => !v)}
            aria-expanded={showDetails}
          >
            <NotebookPen className="size-4" />
            Details
          </button>
        </div>

        {showDetails && (
          <div className="grid gap-3 rounded-2xl border bg-surface/40 p-3.5 animate-in fade-in-0 slide-in-from-top-1">
            <div className="grid grid-cols-2 gap-3">
              <form.AppField name="date">{(field) => <field.DateField label="Date" />}</form.AppField>
              <form.AppField name="time">{(field) => <field.DateField label="Time" type="time" />}</form.AppField>
            </div>
            <form.Field name="notes">
              {(field) => (
                <FieldShell label="Notes">
                  <Textarea
                    rows={2}
                    placeholder="Add a note"
                    value={field.state.value}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </FieldShell>
              )}
            </form.Field>
            <form.AppField name="tagsText">
              {(field) => (
                <field.TextField label="Tags" placeholder="e.g. trip-goa, work" description="Separate tags with commas" />
              )}
            </form.AppField>
          </div>
        )}
      </SheetBody>

      {coarse && (
        <div className="shrink-0 px-4 pt-1 pb-2">
          <AmountKeypad
            onKey={(key) => {
              form.setFieldValue('amount', applyAmountKey(form.getFieldValue('amount'), key))
              form.setFieldMeta('amount', (m) => ({ ...m, isTouched: false }))
            }}
          />
        </div>
      )}

      <SheetFooter className={cn(coarse && 'border-t-0 pt-1')}>
        <form.AppForm>
          <form.SubmitButton size="lg" variant={type === 'income' ? 'income' : 'default'}>
            {isEdit ? 'Save changes' : `Save ${meta.label.toLowerCase()}`}
          </form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}

// ---------------------------------------------------------------------------------------------
// Pieces
// ---------------------------------------------------------------------------------------------

const chipClass =
  'relative inline-flex h-9 items-center gap-1.5 rounded-full border bg-card px-3 text-[13px] font-medium shadow-xs transition-colors hover:bg-accent focus-within:ring-[3px] focus-within:ring-ring/40 outline-none'

function fieldError(errors: readonly unknown[]): string | undefined {
  const e = errors.find(Boolean)
  if (!e) return undefined
  if (typeof e === 'string') return e
  return (e as { message?: string }).message
}

function accountLabel(a: Account) {
  return a.lastFour ? `${a.name} ••${a.lastFour}` : a.name
}

function withIcon(o: { value: string; label: string; icon: React.ComponentType<{ className?: string }> }) {
  const Icon = o.icon
  return { value: o.value, label: o.label, icon: <Icon className="size-4 text-muted-foreground" /> }
}

function CategoryChooser({
  categories,
  value,
  onChange,
  grid,
}: {
  categories: Category[]
  value: string
  onChange: (id: string) => void
  grid: boolean
}) {
  const selectedRef = React.useRef<HTMLButtonElement>(null)
  React.useEffect(() => {
    selectedRef.current?.scrollIntoView({ block: 'nearest', inline: 'center' })
  }, [])

  if (grid) {
    return (
      <div className="grid grid-cols-4 gap-2 animate-in fade-in-0">
        {categories.map((c) => {
          const active = c.id === value
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onChange(c.id)}
              aria-pressed={active}
              className={cn(
                'flex flex-col items-center gap-1.5 rounded-2xl border border-transparent px-1 py-2.5 text-center transition-colors hover:bg-accent',
                active && 'border-primary/40 bg-primary-soft',
              )}
            >
              <IconBadge icon={getIcon(c.icon)} color={c.color} size="sm" />
              <span className="line-clamp-2 text-[11.5px] leading-tight font-medium">{c.name}</span>
            </button>
          )
        })}
      </div>
    )
  }

  return (
    <div className="-mx-5 flex gap-2 overflow-x-auto px-5 py-0.5 scrollbar-none">
      {categories.map((c) => {
        const active = c.id === value
        return (
          <button
            key={c.id}
            ref={active ? selectedRef : undefined}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(c.id)}
            className={cn(
              'flex shrink-0 items-center gap-2 rounded-full border bg-card py-1 pr-3.5 pl-1 text-[13px] font-medium whitespace-nowrap shadow-xs transition-all active:scale-95',
              active ? 'border-primary/50 bg-primary-soft text-primary shadow-none' : 'hover:bg-accent',
            )}
          >
            <IconBadge icon={getIcon(c.icon)} color={c.color} size="xs" className="rounded-full" />
            {c.name}
          </button>
        )
      })}
    </div>
  )
}

function ChipSelect({
  ariaLabel,
  value,
  placeholder,
  options,
  onChange,
  fallbackIcon: FallbackIcon,
  allowNone,
}: {
  ariaLabel: string
  value: string
  placeholder: string
  options: { value: string; label: string; icon: React.ComponentType<{ className?: string }> }[]
  onChange: (value: string) => void
  fallbackIcon: React.ComponentType<{ className?: string }>
  allowNone?: string
}) {
  const selected = options.find((o) => o.value === value)
  const Icon = selected?.icon ?? FallbackIcon
  return (
    <SelectPrimitive.Root value={value || '__none__'} onValueChange={(v) => onChange(v === '__none__' ? '' : v)}>
      <SelectPrimitive.Trigger aria-label={ariaLabel} className={cn(chipClass, !selected && 'text-muted-foreground')}>
        <Icon className="size-4 text-muted-foreground" />
        <span className="max-w-[9rem] truncate">{selected?.label ?? placeholder}</span>
        <ChevronDown className="size-3.5 opacity-50" />
      </SelectPrimitive.Trigger>
      <SelectContent className="min-w-[12rem]">
        {allowNone && (
          <SelectItem value="__none__">
            <span className="text-muted-foreground">{allowNone}</span>
          </SelectItem>
        )}
        {options.map((o) => {
          const OIcon = o.icon
          return (
            <SelectItem key={o.value} value={o.value}>
              <OIcon className="size-4 text-muted-foreground" />
              {o.label}
            </SelectItem>
          )
        })}
      </SelectContent>
    </SelectPrimitive.Root>
  )
}
