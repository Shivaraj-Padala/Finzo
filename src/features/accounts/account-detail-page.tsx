import * as React from 'react'
import { Link, getRouteApi, useNavigate } from '@tanstack/react-router'
import { Archive, ArchiveRestore, CircleCheck, FileQuestion, MoreHorizontal, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DetailRow, EmptyState, Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { ACCOUNT_TYPE_ICONS, ACCOUNT_TYPE_LABELS } from '@/components/shared/icons'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Progress, Skeleton } from '@/components/ui/misc'
import { useAllTransactions } from '@/features/data/queries'
import { useRefData } from '@/features/data/ref-data'
import { useToday } from '@/features/data/use-today'
import { GroupedTransactionList } from '@/features/transactions/transaction-row'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { formatDate, ordinal } from '@/lib/dates'
import { runAction } from '@/lib/report-error'
import { cn } from '@/lib/utils'
import { useAccountEditor } from './account-form'
import { CardBillBadge } from './accounts-page'
import { countAccountUsage, deleteAccount, setAccountArchived } from './api'
import { computeBalances, computeCardState, resolveAccountId } from './balances'

const route = getRouteApi('/more/accounts/$accountId')

export function AccountDetailPage() {
  const { accountId } = route.useParams()
  const { accounts, accountMap, money } = useRefData()
  const txs = useAllTransactions()
  const today = useToday()
  const navigate = useNavigate()
  const editor = useAccountEditor()
  const { openTransaction } = useTransactionSheet()
  const [confirmDelete, setConfirmDelete] = React.useState<number | null>(null)
  const [limit, setLimit] = React.useState(60)

  const account = accountMap.get(accountId)
  if (!account) {
    return (
      <Page>
        <PageHeader title="Account" back="/more/accounts" />
        <Card>
          <EmptyState
            icon={FileQuestion}
            title="Account not found"
            action={
              <Button asChild>
                <Link to="/more/accounts">All accounts</Link>
              </Button>
            }
          />
        </Card>
      </Page>
    )
  }

  if (!txs) {
    return (
      <Page>
        <PageHeader title={account.name} back="/more/accounts" />
        <Skeleton className="h-64 rounded-2xl" />
      </Page>
    )
  }

  const isCard = account.type === 'credit_card'
  const related = txs.filter((t) => t.accountId === account.id || t.toAccountId === account.id)
  const linkedHere = accounts.filter((a) => a.linkedAccountId === account.id)
  // A bank account's history also includes spending via its linked debit cards / UPI handles.
  const history = txs.filter(
    (t) =>
      t.accountId === account.id ||
      t.toAccountId === account.id ||
      (linkedHere.length > 0 && (resolveAccountId(t.accountId, accountMap) === account.id || resolveAccountId(t.toAccountId, accountMap) === account.id)),
  )
  const balance = computeBalances(accounts, txs).get(resolveAccountId(account.id, accountMap) ?? account.id) ?? 0
  const card = isCard ? computeCardState(account, related, today) : null
  const linkedTo = account.linkedAccountId ? accountMap.get(account.linkedAccountId) : undefined

  return (
    <Page className="max-w-3xl">
      <PageHeader
        title={account.name}
        subtitle={ACCOUNT_TYPE_LABELS[account.type]}
        back="/more/accounts"
        actions={
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" aria-label="Account actions">
                <MoreHorizontal className="size-[18px]" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => editor.open(account)}>
                <Pencil /> Edit
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() =>
                  runAction(async () => {
                    await setAccountArchived(account.id, !account.archived)
                    toast(account.archived ? 'Account restored' : 'Account archived — hidden from pickers, history kept')
                  })
                }
              >
                {account.archived ? <ArchiveRestore /> : <Archive />} {account.archived ? 'Restore' : 'Archive'}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={() => runAction(async () => setConfirmDelete(await countAccountUsage(account.id)))}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        }
      />

      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[12.5px] text-muted-foreground">{isCard ? 'Outstanding' : linkedTo ? `Draws from ${linkedTo.name}` : 'Balance'}</p>
            <p className={cn('text-4xl font-semibold tracking-tight', !isCard && balance < 0 && 'text-expense')}>
              {money.format(isCard ? card!.outstanding : balance)}
            </p>
            {account.lastFour && <p className="mt-1 text-[13px] text-muted-foreground">•••• {account.lastFour}</p>}
          </div>
          <IconBadge icon={ACCOUNT_TYPE_ICONS[account.type]} color={account.color} size="lg" />
        </div>

        {card && (
          <div className="mt-5 grid gap-4 border-t pt-4">
            {card.utilizationPct !== null && (
              <div>
                <div className="mb-1.5 flex justify-between text-[12.5px]">
                  <span className="text-muted-foreground">{Math.round(card.utilizationPct)}% of {money.format(account.creditLimit!)} used</span>
                  <span className="font-medium">{money.format(card.available!)} available</span>
                </div>
                <Progress value={card.utilizationPct} tone={card.utilizationPct > 50 ? 'warning' : 'primary'} className="h-2" />
              </div>
            )}
            {card.status !== 'no_cycle' ? (
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
                <div>
                  <p className="text-[12px] text-muted-foreground">Last statement</p>
                  <p className="font-semibold">{money.format(card.statementBalance)}</p>
                  <p className="text-[12px] text-muted-foreground">{formatDate(card.lastStatementDate!, { day: 'numeric', month: 'short' })}</p>
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground">Amount due</p>
                  <p className="font-semibold">{money.format(card.amountDue)}</p>
                  <CardBillBadge state={card} />
                </div>
                <div>
                  <p className="text-[12px] text-muted-foreground">This cycle</p>
                  <p className="font-semibold">{money.format(card.currentCycleSpend)}</p>
                  <p className="text-[12px] text-muted-foreground">spent since statement</p>
                </div>
              </div>
            ) : (
              <p className="text-[13px] text-muted-foreground">Add statement and due days to track bills and due dates.</p>
            )}
            {card.amountDue > 0 && (
              <Button
                onClick={() =>
                  openTransaction({
                    type: 'transfer',
                    preset: { toAccountId: account.id, amount: card.amountDue, title: `${account.name} bill payment` },
                  })
                }
              >
                <CircleCheck /> Pay {money.format(card.amountDue)}
              </Button>
            )}
          </div>
        )}
      </Card>

      <Card className="mt-4">
        <CardContent className="divide-y pt-2">
          {account.institution && <DetailRow label="Bank / provider">{account.institution}</DetailRow>}
          {isCard && account.statementDay && <DetailRow label="Statement day">{ordinal(account.statementDay)} of each month</DetailRow>}
          {isCard && account.dueDay && <DetailRow label="Payment due">{ordinal(account.dueDay)} of each month</DetailRow>}
          {linkedTo && (
            <DetailRow label="Linked account">
              <Link to="/more/accounts/$accountId" params={{ accountId: linkedTo.id }} className="text-primary hover:underline">
                {linkedTo.name}
              </Link>
            </DetailRow>
          )}
          {linkedHere.length > 0 && <DetailRow label="Linked cards & UPI">{linkedHere.map((a) => a.name).join(', ')}</DetailRow>}
          <DetailRow label="Transactions">{history.length}</DetailRow>
          {account.notes && <DetailRow label="Notes">{account.notes}</DetailRow>}
        </CardContent>
      </Card>

      <section className="mt-6">
        <SectionTitle
          title="Activity"
          action={
            <Link to="/transactions" search={{ account: account.id, period: 'all' }} className="text-[13px] font-medium text-primary hover:underline">
              Filter all
            </Link>
          }
        />
        {history.length ? (
          <>
            <GroupedTransactionList transactions={history.slice(0, limit)} />
            {history.length > limit && (
              <div className="mt-4 flex justify-center">
                <Button variant="outline" onClick={() => setLimit((l) => l + 60)}>
                  Show more
                </Button>
              </div>
            )}
          </>
        ) : (
          <Card className="px-4 py-10 text-center text-sm text-muted-foreground">No transactions on this account yet.</Card>
        )}
      </section>

      {editor.element}
      <ConfirmDialog
        open={confirmDelete !== null}
        onOpenChange={(o) => !o && setConfirmDelete(null)}
        title={`Delete ${account.name}?`}
        description={
          confirmDelete
            ? `${confirmDelete} transaction${confirmDelete === 1 ? '' : 's'} will be kept but no longer assigned to an account. Consider archiving instead.`
            : 'This account has no transactions.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          await deleteAccount(account.id)
          void navigate({ to: '/more/accounts', replace: true })
          toast('Account deleted')
        }}
      />
    </Page>
  )
}
