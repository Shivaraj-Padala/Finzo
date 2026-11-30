import * as React from 'react'
import { Archive, ArchiveRestore, Minus, MoreHorizontal, PartyPopper, Pencil, PiggyBank, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { amountString, dateString, optionalDateString } from '@/components/form/validators'
import { ColorPicker } from '@/components/shared/color-picker'
import { EmptyState, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { COLOR_VAR, getIcon } from '@/components/shared/icons'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Badge, Label, Progress, Skeleton } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetBody, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { COLOR_KEYS, type ColorKey, type Goal, type GoalContribution } from '@/db/schema'
import { useGoalContributions, useGoals } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { useToday } from '@/features/data/use-today'
import { formatDate, monthsBetween } from '@/lib/dates'
import { amountToInput, cn, parseAmount, percent, round2, sumBy } from '@/lib/utils'
import { runAction } from '@/lib/report-error'
import { addContribution, deleteContribution, deleteGoal, restoreContribution, saveGoal, setGoalArchived } from './api'

const GOAL_ICONS = ['piggy-bank', 'umbrella', 'plane', 'house', 'car', 'laptop', 'graduation-cap', 'gem', 'gift', 'baby', 'heart-pulse', 'target'] as const

export function GoalsPage() {
  const goals = useGoals()
  const contributions = useGoalContributions()
  const { money } = useRefData()
  const today = useToday()
  const [editor, setEditor] = React.useState<{ open: boolean; goal?: Goal; key: number }>({ open: false, key: 0 })
  const [moneySheet, setMoneySheet] = React.useState<{ open: boolean; goal?: Goal; mode: 'add' | 'withdraw'; key: number }>({ open: false, mode: 'add', key: 0 })
  const [detail, setDetail] = React.useState<{ open: boolean; goalId?: string }>({ open: false })
  const [toDelete, setToDelete] = React.useState<Goal | null>(null)

  const openEditor = (goal?: Goal) => setEditor((s) => ({ open: true, goal, key: s.key + 1 }))
  const openMoney = (goal: Goal, mode: 'add' | 'withdraw') => setMoneySheet((s) => ({ open: true, goal, mode, key: s.key + 1 }))

  const header = (
    <PageHeader
      title="Savings goals"
      subtitle="Plans"
      back="/plans"
      actions={
        <Button size="sm" onClick={() => openEditor()}>
          <Plus /> New goal
        </Button>
      }
    />
  )

  if (!goals || !contributions) {
    return (
      <Page>
        {header}
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  const savedOf = (id: string) => round2(sumBy(contributions.filter((c) => c.goalId === id), (c) => c.amount))
  const active = goals.filter((g) => g.status === 'active')
  const achieved = goals.filter((g) => g.status === 'achieved')
  const archived = goals.filter((g) => g.status === 'archived')
  const totalSaved = sumBy([...active, ...achieved], (g) => savedOf(g.id))
  const totalTarget = sumBy([...active, ...achieved], (g) => g.targetAmount)
  const detailGoal = goals.find((g) => g.id === detail.goalId)

  const card = (g: Goal) => (
    <GoalCard
      key={g.id}
      goal={g}
      saved={savedOf(g.id)}
      today={today}
      onOpen={() => setDetail({ open: true, goalId: g.id })}
      onAdd={() => openMoney(g, 'add')}
      onWithdraw={() => openMoney(g, 'withdraw')}
      onEdit={() => openEditor(g)}
      onDelete={() => setToDelete(g)}
    />
  )

  return (
    <Page>
      {header}
      {goals.length === 0 ? (
        <Card>
          <EmptyState
            icon={PiggyBank}
            title="Save towards something"
            description="An emergency fund, a trip, a new laptop — set a target and track every contribution."
            action={
              <Button onClick={() => openEditor()}>
                <Plus /> Create a goal
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-5">
          <Card className="p-5">
            <p className="text-[12.5px] text-muted-foreground">Saved across goals</p>
            <p className="text-3xl font-semibold tracking-tight">{money.format(totalSaved)}</p>
            <Progress value={percent(totalSaved, totalTarget)} tone="income" className="mt-3 h-2.5" />
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">
              {Math.round(percent(totalSaved, totalTarget))}% of {money.format(totalTarget)} · {active.length} active
              {achieved.length > 0 && ` · ${achieved.length} achieved`}
            </p>
          </Card>
          {active.length > 0 && (
            <section>
              <SectionTitle title="In progress" />
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{active.map(card)}</div>
            </section>
          )}
          {achieved.length > 0 && (
            <section>
              <SectionTitle title="Achieved" />
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{achieved.map(card)}</div>
            </section>
          )}
          {archived.length > 0 && (
            <section>
              <SectionTitle title="Archived" />
              <div className="grid gap-3 opacity-80 md:grid-cols-2 xl:grid-cols-3">{archived.map(card)}</div>
            </section>
          )}
        </div>
      )}

      <Sheet open={editor.open} onOpenChange={(o) => setEditor((s) => ({ ...s, open: o }))}>
        <SheetContent aria-describedby={undefined}>
          <GoalForm key={editor.key} goal={editor.goal} onDone={() => setEditor((s) => ({ ...s, open: false }))} />
        </SheetContent>
      </Sheet>
      <Sheet open={moneySheet.open} onOpenChange={(o) => setMoneySheet((s) => ({ ...s, open: o }))}>
        <SheetContent>
          {moneySheet.goal && (
            <ContributionForm
              key={moneySheet.key}
              goal={moneySheet.goal}
              mode={moneySheet.mode}
              saved={savedOf(moneySheet.goal.id)}
              onDone={() => setMoneySheet((s) => ({ ...s, open: false }))}
            />
          )}
        </SheetContent>
      </Sheet>
      <GoalDetailSheet
        goal={detailGoal}
        contributions={contributions.filter((c) => c.goalId === detail.goalId)}
        open={detail.open && !!detailGoal}
        onOpenChange={(o) => setDetail((s) => ({ ...s, open: o }))}
      />
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description="The goal and its contribution history will be removed."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!toDelete) return
          await deleteGoal(toDelete.id)
          toast('Goal deleted')
        }}
      />
    </Page>
  )
}

function GoalCard({
  goal,
  saved,
  today,
  onOpen,
  onAdd,
  onWithdraw,
  onEdit,
  onDelete,
}: {
  goal: Goal
  saved: number
  today: string
  onOpen: () => void
  onAdd: () => void
  onWithdraw: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const { money } = useRefData()
  const pct = percent(saved, goal.targetAmount)
  const remaining = Math.max(0, goal.targetAmount - saved)
  const monthsLeft = goal.targetDate ? Math.max(0, monthsBetween(goal.targetDate.slice(0, 7), today.slice(0, 7))) : null
  const perMonth = monthsLeft !== null && remaining > 0 ? remaining / Math.max(1, monthsLeft) : null
  const overdue = goal.targetDate && goal.targetDate < today && remaining > 0

  return (
    <Card className="flex flex-col p-4">
      <div className="flex items-start gap-3">
        <button type="button" onClick={onOpen} className="flex min-w-0 flex-1 items-start gap-3 text-left">
          <IconBadge icon={getIcon(goal.icon)} color={goal.color} />
          <div className="min-w-0">
            <p className="truncate text-[15px] font-semibold">{goal.name}</p>
            <p className="text-[12.5px] text-muted-foreground">
              {goal.targetDate ? `By ${formatDate(goal.targetDate, { month: 'short', year: 'numeric' })}` : 'No deadline'}
            </p>
          </div>
        </button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${goal.name}`}>
              <MoreHorizontal className="size-[18px]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={onEdit}>
              <Pencil /> Edit goal
            </DropdownMenuItem>
            {saved > 0 && (
              <DropdownMenuItem onSelect={onWithdraw}>
                <Minus /> Withdraw
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              onSelect={() =>
                runAction(async () => {
                  await setGoalArchived(goal, goal.status !== 'archived')
                  toast(goal.status === 'archived' ? 'Goal restored' : 'Goal archived')
                })
              }
            >
              {goal.status === 'archived' ? <ArchiveRestore /> : <Archive />}
              {goal.status === 'archived' ? 'Restore' : 'Archive'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={onDelete}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      <div className="mt-4 flex items-baseline justify-between gap-2">
        <p className="text-xl font-semibold tracking-tight">{money.format(saved)}</p>
        <p className="text-[13px] text-muted-foreground">of {money.format(goal.targetAmount)}</p>
      </div>
      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.min(100, pct)}%`, background: COLOR_VAR[goal.color] }} />
      </div>
      <div className="mt-2 flex min-h-5 items-center justify-between gap-2 text-[12.5px]">
        {goal.status === 'achieved' ? (
          <Badge variant="income">
            <PartyPopper /> Achieved{goal.achievedOn ? ` ${formatDate(goal.achievedOn, { day: 'numeric', month: 'short' })}` : ''}
          </Badge>
        ) : overdue ? (
          <span className="text-warning">Target date passed · {money.format(remaining)} to go</span>
        ) : perMonth !== null ? (
          <span className="text-muted-foreground">Save {money.format(perMonth)}/month to stay on track</span>
        ) : (
          <span className="text-muted-foreground">{money.format(remaining)} to go</span>
        )}
        <span className="font-medium tabular-nums">{Math.round(pct)}%</span>
      </div>
      {goal.status !== 'archived' && (
        <Button variant="soft" className="mt-4" onClick={onAdd}>
          <Plus /> Add money
        </Button>
      )}
    </Card>
  )
}

const goalSchema = z.object({
  name: z.string().trim().min(1, 'Name your goal').max(50),
  targetAmount: amountString('Enter a target amount'),
  targetDate: optionalDateString,
  icon: z.string(),
  color: z.enum(COLOR_KEYS),
  notes: z.string().max(300),
})

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: () => void }) {
  const form = useAppForm({
    defaultValues: {
      name: goal?.name ?? '',
      targetAmount: amountToInput(goal?.targetAmount),
      targetDate: goal?.targetDate ?? '',
      icon: goal?.icon ?? 'piggy-bank',
      color: goal?.color ?? ('emerald' as ColorKey),
      notes: goal?.notes ?? '',
    },
    validators: { onChange: goalSchema },
    onSubmit: async ({ value }) => {
      await saveGoal(
        {
          name: value.name.trim(),
          targetAmount: parseAmount(value.targetAmount),
          targetDate: value.targetDate || null,
          icon: value.icon,
          color: value.color,
          notes: value.notes.trim(),
        },
        goal,
      )
      toast.success(goal ? 'Goal updated' : 'Goal created')
      onDone()
    },
  })
  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{goal ? 'Edit goal' : 'New savings goal'}</SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <form.AppField name="name">{(field) => <field.TextField label="Goal" placeholder="e.g. Emergency fund" autoFocus={!goal} />}</form.AppField>
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="targetAmount">{(field) => <field.AmountField label="Target amount" />}</form.AppField>
          <form.AppField name="targetDate">{(field) => <field.DateField label="Target date (optional)" />}</form.AppField>
        </div>
        <form.Subscribe selector={(s) => s.values.color}>
          {(color) => (
            <form.Field name="icon">
              {(field) => (
                <div className="grid gap-1.5">
                  <Label>Icon</Label>
                  <div className="grid grid-cols-6 gap-2">
                    {GOAL_ICONS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-pressed={field.state.value === key}
                        onClick={() => field.handleChange(key)}
                        className={cn('flex justify-center rounded-xl p-1 ring-2 ring-transparent transition', field.state.value === key && 'ring-primary')}
                      >
                        <IconBadge icon={getIcon(key)} color={color} size="sm" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form.Field>
          )}
        </form.Subscribe>
        <form.Field name="color">{(field) => <ColorPicker value={field.state.value} onChange={(c) => field.handleChange(c)} />}</form.Field>
        <form.AppField name="notes">{(field) => <field.TextareaField label="Notes" rows={2} placeholder="Optional" />}</form.AppField>
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg">{goal ? 'Save' : 'Create goal'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}

const contributionSchema = z.object({ amount: amountString(), date: dateString, note: z.string().max(120) })

function ContributionForm({
  goal,
  mode,
  saved,
  onDone,
}: {
  goal: Goal
  mode: 'add' | 'withdraw'
  saved: number
  onDone: () => void
}) {
  const { money } = useRefData()
  const today = useToday()
  const [current, setCurrent] = React.useState(mode)
  const form = useAppForm({
    defaultValues: { amount: '', date: today, note: '' },
    validators: { onChange: contributionSchema },
    onSubmit: async ({ value }) => {
      const amount = parseAmount(value.amount)
      if (current === 'withdraw' && amount > saved) {
        toast.error(`You can withdraw at most ${money.format(saved)}`)
        return
      }
      await addContribution(goal.id, current === 'withdraw' ? -amount : amount, value.date, value.note.trim())
      toast.success(current === 'withdraw' ? `Withdrew ${money.format(amount)}` : `Added ${money.format(amount)} to ${goal.name}`)
      onDone()
    },
  })
  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{goal.name}</SheetTitle>
        <SheetDescription>
          {money.format(saved)} saved of {money.format(goal.targetAmount)}
        </SheetDescription>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <Segmented
          value={current}
          onValueChange={setCurrent}
          options={[
            { value: 'add', label: 'Add money', icon: Plus },
            { value: 'withdraw', label: 'Withdraw', icon: Minus },
          ]}
        />
        <div className="grid grid-cols-2 gap-3">
          <form.AppField name="amount">{(field) => <field.AmountField label="Amount" autoFocus />}</form.AppField>
          <form.AppField name="date">{(field) => <field.DateField label="Date" max={today} />}</form.AppField>
        </div>
        <form.AppField name="note">{(field) => <field.TextField label="Note" placeholder="Optional" />}</form.AppField>
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg" variant={current === 'withdraw' ? 'outline' : 'default'}>
            {current === 'withdraw' ? 'Withdraw' : 'Add to goal'}
          </form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}

function GoalDetailSheet({
  goal,
  contributions,
  open,
  onOpenChange,
}: {
  goal: Goal | undefined
  contributions: GoalContribution[]
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { money } = useRefData()
  if (!goal) return null
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent>
        <SheetHeader>
          <div className="flex items-center gap-3">
            <IconBadge icon={getIcon(goal.icon)} color={goal.color} />
            <div>
              <SheetTitle>{goal.name}</SheetTitle>
              <SheetDescription>Target {money.format(goal.targetAmount)}</SheetDescription>
            </div>
          </div>
        </SheetHeader>
        <SheetBody>
          {goal.notes && <p className="mb-3 rounded-xl bg-surface/70 p-3 text-sm">{goal.notes}</p>}
          <p className="mb-2 text-[13px] font-semibold text-muted-foreground">Contributions</p>
          {contributions.length ? (
            <ul className="divide-y rounded-2xl border px-3.5">
              {contributions.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                  <span>
                    {formatDate(c.date)}
                    {c.note && <span className="block text-[12px] text-muted-foreground">{c.note}</span>}
                  </span>
                  <span className="flex items-center gap-3">
                    <span className={cn('font-semibold tabular-nums', c.amount >= 0 ? 'text-income' : 'text-expense')}>{money.signed(c.amount)}</span>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      aria-label={`Remove ${money.format(Math.abs(c.amount))} from ${formatDate(c.date)}`}
                      className="-mr-1.5 text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        runAction(async () => {
                          const removed = await deleteContribution(c.id)
                          if (!removed) return
                          toast('Contribution removed', {
                            action: { label: 'Undo', onClick: () => runAction(() => restoreContribution(removed)) },
                          })
                        })
                      }
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="rounded-2xl border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">No contributions yet.</p>
          )}
        </SheetBody>
      </SheetContent>
    </Sheet>
  )
}
