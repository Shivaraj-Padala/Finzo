import * as React from 'react'
import { CalendarClock, Plus } from 'lucide-react'
import { EmptyState, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { useRefData } from '@/features/data/ref-data'
import { CommitmentRow } from '@/features/plans/commitment-row'
import { isAttention } from '@/features/plans/commitments'
import { usePlans } from '@/features/plans/use-plans'
import { sumBy } from '@/lib/utils'
import { RecurringDetailSheet, RecurringRow } from './recurring-components'
import { useRecurringEditor } from './recurring-form'
import { monthlyEquivalent } from './schedule'

type Tab = 'active' | 'paused' | 'ended'

export function BillsPage() {
  const plans = usePlans(30)
  const { money } = useRefData()
  const editor = useRecurringEditor()
  const [tab, setTab] = React.useState<Tab>('active')
  const [selectedId, setSelectedId] = React.useState<string | null>(null)
  const [detailOpen, setDetailOpen] = React.useState(false)

  const header = (
    <PageHeader
      title="Bills & subscriptions"
      subtitle="Plans"
      back="/plans"
      actions={
        <Button size="sm" onClick={() => editor.open('expense')}>
          <Plus /> Add
        </Button>
      }
    />
  )

  if (!plans) {
    return (
      <Page>
        {header}
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  const items = plans.recurring.filter((r) => r.kind === 'expense')
  const stateOf = (id: string) => plans.recurringStates.get(id)!
  const active = items.filter((r) => stateOf(r.id).lifecycle === 'active')
  const paused = items.filter((r) => stateOf(r.id).lifecycle === 'paused')
  const ended = items.filter((r) => ['cancelled', 'expired'].includes(stateOf(r.id).lifecycle))
  const lists: Record<Tab, typeof items> = { active, paused, ended }
  const shown = [...lists[tab]].sort(
    (a, b) => (stateOf(a.id).nextDue ?? '9999').localeCompare(stateOf(b.id).nextDue ?? '9999') || a.name.localeCompare(b.name),
  )

  const recurringCommitments = plans.commitments.filter((c) => c.source === 'recurring' && c.flow === 'expense')
  const attention = recurringCommitments.filter(isAttention)
  const next30 = recurringCommitments.filter((c) => c.daysUntil >= 0 && c.daysUntil <= 30)
  const monthly = sumBy(active, monthlyEquivalent)
  const selected = items.find((i) => i.id === selectedId) ?? null

  return (
    <Page>
      {header}
      {items.length === 0 ? (
        <Card>
          <EmptyState
            icon={CalendarClock}
            title="No recurring payments yet"
            description="Add rent, utilities, internet, insurance, OTT subscriptions, gym, school fees — anything that repeats."
            action={
              <Button onClick={() => editor.open('expense')}>
                <Plus /> Add a recurring payment
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-start">
          <div className="grid gap-5">
            <Card className="grid grid-cols-3 divide-x p-0">
              <Summary label="Per month" value={money.format(monthly)} />
              <Summary label="Per year" value={money.compact(monthly * 12)} />
              <Summary label="Next 30 days" value={money.compact(sumBy(next30, (c) => c.amount))} />
            </Card>

            {attention.length > 0 && (
              <section>
                <SectionTitle title="Needs attention" />
                <Card className="p-1.5">
                  {attention.map((c) => (
                    <CommitmentRow key={c.key} c={c} />
                  ))}
                </Card>
              </section>
            )}

            <section>
              <Segmented
                className="mb-3"
                value={tab}
                onValueChange={setTab}
                options={[
                  { value: 'active', label: `Active (${active.length})` },
                  { value: 'paused', label: `Paused (${paused.length})` },
                  { value: 'ended', label: `Ended (${ended.length})` },
                ]}
              />
              <Card className="p-1.5">
                {shown.length ? (
                  shown.map((r) => (
                    <RecurringRow
                      key={r.id}
                      item={r}
                      state={stateOf(r.id)}
                      onOpen={() => {
                        setSelectedId(r.id)
                        setDetailOpen(true)
                      }}
                    />
                  ))
                ) : (
                  <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                    {tab === 'paused' ? 'Nothing paused.' : tab === 'ended' ? 'No cancelled or expired payments.' : 'No active payments.'}
                  </p>
                )}
              </Card>
            </section>
          </div>

          <aside className="grid gap-2">
            <SectionTitle title="Coming up" />
            <Card className="p-1.5">
              {next30.length ? (
                next30.slice(0, 10).map((c) => <CommitmentRow key={c.key} c={c} compact />)
              ) : (
                <p className="px-4 py-8 text-center text-sm text-muted-foreground">Nothing due in the next 30 days.</p>
              )}
            </Card>
          </aside>
        </div>
      )}

      <RecurringDetailSheet
        item={selected}
        state={selected ? stateOf(selected.id) : undefined}
        occurrences={selected ? (plans.occurrencesBySource.get(selected.id) ?? []) : []}
        commitments={plans.commitments}
        open={detailOpen && !!selected}
        onOpenChange={setDetailOpen}
        onEdit={(item) => editor.open(item.kind, item)}
      />
      {editor.element}
    </Page>
  )
}

function Summary({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 px-3 py-3.5 text-center">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p className="truncate text-base font-semibold sm:text-lg">{value}</p>
    </div>
  )
}
