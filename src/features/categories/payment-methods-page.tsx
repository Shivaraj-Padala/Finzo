import * as React from 'react'
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { PAYMENT_METHOD_ICONS, PAYMENT_METHOD_LABELS } from '@/components/shared/icons'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { PAYMENT_METHOD_KINDS, type PaymentMethod } from '@/db/schema'
import { deletePaymentMethod, savePaymentMethod, setPaymentMethodArchived } from '@/features/accounts/api'
import { useRefData } from '@/features/data/ref-data'
import { runAction } from '@/lib/report-error'

export function PaymentMethodsPage() {
  const { paymentMethods } = useRefData()
  const [editor, setEditor] = React.useState<{ open: boolean; method?: PaymentMethod; key: number }>({ open: false, key: 0 })
  const [toDelete, setToDelete] = React.useState<PaymentMethod | null>(null)
  const open = (method?: PaymentMethod) => setEditor((s) => ({ open: true, method, key: s.key + 1 }))

  const row = (m: PaymentMethod) => {
    const Icon = PAYMENT_METHOD_ICONS[m.kind]
    return (
      <div key={m.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
        <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[15px] font-medium">{m.name}</p>
          <p className="text-[12.5px] text-muted-foreground">{PAYMENT_METHOD_LABELS[m.kind]}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${m.name}`}>
              <MoreHorizontal className="size-[18px]" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            <DropdownMenuItem onSelect={() => open(m)}>
              <Pencil /> Rename
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() =>
                runAction(async () => {
                  await setPaymentMethodArchived(m.id, !m.archived)
                  toast(m.archived ? `${m.name} restored` : `${m.name} hidden from pickers`)
                })
              }
            >
              {m.archived ? <ArchiveRestore /> : <Archive />} {m.archived ? 'Restore' : 'Archive'}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {m.builtIn ? (
              <DropdownMenuLabel className="max-w-56 font-normal">Built-in methods can be archived, not deleted.</DropdownMenuLabel>
            ) : (
              <DropdownMenuItem destructive onSelect={() => setToDelete(m)}>
                <Trash2 /> Delete
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    )
  }

  const active = paymentMethods.filter((m) => !m.archived)
  const archived = paymentMethods.filter((m) => m.archived)

  return (
    <Page className="max-w-2xl">
      <PageHeader
        title="Payment methods"
        subtitle="More"
        back="/more"
        actions={
          <Button size="sm" onClick={() => open()}>
            <Plus /> Add
          </Button>
        }
      />
      <Card className="p-1.5">{active.map(row)}</Card>
      <p className="mt-2 px-1 text-[12.5px] text-muted-foreground">
        Add your own methods — e.g. a meal card, a wallet app or a gift card. Specific bank accounts and cards live under Accounts.
      </p>
      {archived.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Archived" />
          <Card className="p-1.5 opacity-75">{archived.map(row)}</Card>
        </section>
      )}
      <Sheet open={editor.open} onOpenChange={(o) => setEditor((s) => ({ ...s, open: o }))}>
        <SheetContent aria-describedby={undefined}>
          <MethodForm key={editor.key} method={editor.method} onDone={() => setEditor((s) => ({ ...s, open: false }))} />
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.name}?`}
        description="Transactions using it are kept, without a payment method."
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!toDelete) return
          await deletePaymentMethod(toDelete.id)
          toast('Payment method deleted')
        }}
      />
    </Page>
  )
}

const schema = z.object({ name: z.string().trim().min(1, 'Name it').max(40), kind: z.enum(PAYMENT_METHOD_KINDS) })

function MethodForm({ method, onDone }: { method?: PaymentMethod; onDone: () => void }) {
  const form = useAppForm({
    defaultValues: { name: method?.name ?? '', kind: method?.kind ?? ('other' as PaymentMethod['kind']) },
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      await savePaymentMethod({ name: value.name.trim(), kind: method?.builtIn ? method.kind : value.kind }, method)
      toast.success(method ? 'Saved' : 'Payment method added')
      onDone()
    },
  })
  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{method ? 'Edit payment method' : 'New payment method'}</SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <form.AppField name="name">{(field) => <field.TextField label="Name" placeholder="e.g. Meal card" autoFocus />}</form.AppField>
        {!method?.builtIn && (
          <form.AppField name="kind">
            {(field) => (
              <field.SelectField
                label="Type"
                options={PAYMENT_METHOD_KINDS.map((k) => {
                  const Icon = PAYMENT_METHOD_ICONS[k]
                  return { value: k, label: PAYMENT_METHOD_LABELS[k], icon: <Icon className="size-4 text-muted-foreground" /> }
                })}
              />
            )}
          </form.AppField>
        )}
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg">{method ? 'Save' : 'Add'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
