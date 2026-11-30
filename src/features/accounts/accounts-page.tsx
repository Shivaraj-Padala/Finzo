import { Link } from '@tanstack/react-router'
import { ChevronRight, Plus, WalletCards } from 'lucide-react'
import { EmptyState, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_LABELS } from '@/components/shared/icons'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Badge, Progress, Skeleton } from '@/components/ui/misc'
import type { Account } from '@/db/schema'
import { useAllTransactions } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { useToday } from '@/features/data/use-today'
import { usePlans } from '@/features/plans/use-plans'
import { formatDate } from '@/lib/dates'
import { cn, sumBy } from '@/lib/utils'
import { useAccountEditor } from './account-form'
import { computeBalances, computeCardState, tracksOwnBalance, type CardState } from './balances'

export function AccountsPage() {
  const { accounts, money } = useRefData()
  const txs = useAllTransactions()
  const plans = usePlans(30)
  const today = useToday()
  const editor = useAccountEditor()

  const header = (
    <PageHeader
      title="Accounts & cards"
      subtitle="More"
      back="/more"
      actions={
        <Button size="sm" onClick={() => editor.open()}>
          <Plus /> Add
        </Button>
      }
    />
  )

  if (!txs || !plans) {
    return (
      <Page>
        {header}
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  const balances = computeBalances(accounts, txs)
  const visible = accounts.filter((a) => !a.archived)
  const archived = accounts.filter((a) => a.archived)
  const banks = visible.filter((a) => a.type !== 'credit_card' && tracksOwnBalance(a))
  const linked = visible.filter((a) => !tracksOwnBalance(a))
  const cards = visible.filter((a) => a.type === 'credit_card')
  const cardStates = cards.map((c) => computeCardState(c, txs.filter((t) => t.accountId === c.id || t.toAccountId === c.id), today))

  const assets = sumBy(banks, (a) => balances.get(a.id) ?? 0)
  const cardDebt = sumBy(cardStates, (c) => c.outstanding)
  const loanDebt = plans.totals.loanOutstanding
  const netWorth = assets - cardDebt - loanDebt

  return (
    <Page>
      {header}
      <Card className="p-5">
        <p className="text-[12.5px] text-muted-foreground">Net worth</p>
        <p className={cn('text-3xl font-semibold tracking-tight', netWorth < 0 && 'text-expense')}>{money.format(netWorth)}</p>
        <div className="mt-4 grid grid-cols-3 gap-3 border-t pt-4 text-sm">
          <div>
            <p className="text-[12px] text-muted-foreground">Accounts</p>
            <p className="font-semibold text-income">{money.compact(assets)}</p>
          </div>
          <div>
            <p className="text-[12px] text-muted-foreground">Card dues</p>
            <p className="font-semibold">{money.compact(cardDebt)}</p>
          </div>
          <Link to="/plans/loans" className="hover:underline">
            <p className="text-[12px] text-muted-foreground">Loans</p>
            <p className="font-semibold">{money.compact(loanDebt)}</p>
          </Link>
        </div>
      </Card>

      {visible.length === 0 && (
        <Card className="mt-5">
          <EmptyState icon={WalletCards} title="No accounts yet" description="Add bank accounts, cards and UPI handles to track balances." />
        </Card>
      )}

      {banks.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Bank accounts & cash" />
          <Card className="p-1.5">
            {banks.map((a) => (
              <AccountRow key={a.id} account={a} value={money.format(balances.get(a.id) ?? 0)} negative={(balances.get(a.id) ?? 0) < 0} />
            ))}
          </Card>
        </section>
      )}

      {cards.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Credit cards" />
          <div className="grid gap-3 md:grid-cols-2">
            {cardStates.map((s) => (
              <CreditCardTile key={s.account.id} state={s} />
            ))}
          </div>
        </section>
      )}

      {linked.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Debit cards & UPI" />
          <Card className="p-1.5">
            {linked.map((a) => (
              <AccountRow
                key={a.id}
                account={a}
                value={<span className="text-[12.5px] font-normal text-muted-foreground">via {accounts.find((x) => x.id === a.linkedAccountId)?.name}</span>}
              />
            ))}
          </Card>
        </section>
      )}

      {archived.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Archived" />
          <Card className="p-1.5 opacity-75">
            {archived.map((a) => (
              <AccountRow key={a.id} account={a} value={money.format(balances.get(a.id) ?? 0)} />
            ))}
          </Card>
        </section>
      )}

      <div className="mt-6 flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={() => editor.open(undefined, 'credit_card')}>
          <Plus /> Credit card
        </Button>
        <Button variant="outline" size="sm" onClick={() => editor.open(undefined, 'upi')}>
          <Plus /> UPI account
        </Button>
        <Button variant="outline" size="sm" onClick={() => editor.open(undefined, 'debit_card')}>
          <Plus /> Debit card
        </Button>
      </div>
      {editor.element}
    </Page>
  )
}

function AccountRow({ account, value, negative }: { account: Account; value: React.ReactNode; negative?: boolean }) {
  return (
    <Link
      to="/more/accounts/$accountId"
      params={{ accountId: account.id }}
      className="flex items-center gap-3 rounded-xl px-2 py-2.5 transition-colors hover:bg-accent/60"
    >
      <IconBadge icon={ACCOUNT_TYPE_ICONS[account.type]} color={account.color} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium">
          {account.name}
          {account.lastFour && <span className="ml-1.5 text-[13px] text-muted-foreground">••{account.lastFour}</span>}
        </p>
        <p className="truncate text-[12.5px] text-muted-foreground">
          {[account.institution, ACCOUNT_TYPE_LABELS[account.type]].filter(Boolean).join(' · ')}
        </p>
      </div>
      <span className={cn('text-[15px] font-semibold tabular-nums', negative && 'text-expense')}>{value}</span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  )
}

export function CardBillBadge({ state }: { state: CardState }) {
  if (state.status === 'no_cycle') return <Badge variant="muted">Set statement & due days</Badge>
  if (state.status === 'paid') return <Badge variant="income">Statement paid</Badge>
  if (state.status === 'overdue') return <Badge variant="expense">Overdue since {formatDate(state.dueDate!, { day: 'numeric', month: 'short' })}</Badge>
  return <Badge variant="warning">Due {formatDate(state.dueDate!, { day: 'numeric', month: 'short' })}</Badge>
}

function CreditCardTile({ state }: { state: CardState }) {
  const { money } = useRefData()
  const a = state.account
  return (
    <Link to="/more/accounts/$accountId" params={{ accountId: a.id }} className="group block">
      <Card className="p-4 transition-colors group-hover:bg-accent/30">
        <div className="flex items-center gap-3">
          <IconBadge icon={ACCOUNT_TYPE_ICONS.credit_card} color={a.color} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-[15px] font-semibold">
              {a.name}
              {a.lastFour && <span className="ml-1.5 text-[13px] font-normal text-muted-foreground">••{a.lastFour}</span>}
            </p>
            <p className="truncate text-[12.5px] text-muted-foreground">{a.institution || 'Credit card'}</p>
          </div>
          <ChevronRight className="size-4 text-muted-foreground" />
        </div>
        <div className="mt-4 flex items-end justify-between">
          <div>
            <p className="text-[12px] text-muted-foreground">Outstanding</p>
            <p className="text-xl font-semibold tracking-tight">{money.format(state.outstanding)}</p>
          </div>
          {state.available !== null && (
            <div className="text-right">
              <p className="text-[12px] text-muted-foreground">Available</p>
              <p className="font-semibold tabular-nums">{money.format(state.available)}</p>
            </div>
          )}
        </div>
        {state.utilizationPct !== null && (
          <>
            <Progress value={state.utilizationPct} tone={state.utilizationPct > 50 ? 'warning' : 'primary'} className="mt-3 h-1.5" />
            <p className="mt-1.5 text-[12px] text-muted-foreground">{Math.round(state.utilizationPct)}% of limit used</p>
          </>
        )}
        <div className="mt-3 flex items-center justify-between gap-2">
          <CardBillBadge state={state} />
          {state.amountDue > 0 && <span className="text-[13px] font-semibold tabular-nums">{money.format(state.amountDue)} due</span>}
        </div>
      </Card>
    </Link>
  )
}
