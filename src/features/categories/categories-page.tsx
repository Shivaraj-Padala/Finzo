import * as React from 'react'
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { submitHandler, useAppForm } from '@/components/form/form'
import { ColorPicker } from '@/components/shared/color-picker'
import { Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { IconBadge } from '@/components/shared/icon-badge'
import { ICON_KEYS, getIcon } from '@/components/shared/icons'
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
import { Label } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { COLOR_KEYS, type Category, type CategoryKind } from '@/db/schema'
import { countCategoryUsage, deleteCategory, saveCategory, setCategoryArchived } from '@/features/accounts/api'
import { useRefData } from '@/features/data/ref-data'
import { runAction } from '@/lib/report-error'
import { cn } from '@/lib/utils'

export function CategoriesPage() {
  const { categories } = useRefData()
  const [kind, setKind] = React.useState<CategoryKind>('expense')
  const [editor, setEditor] = React.useState<{ open: boolean; category?: Category; key: number }>({ open: false, key: 0 })
  const [toDelete, setToDelete] = React.useState<{ category: Category; usage: number } | null>(null)

  const list = categories.filter((c) => c.kind === kind)
  const active = list.filter((c) => !c.archived)
  const archived = list.filter((c) => c.archived)

  const row = (c: Category) => (
    <div key={c.id} className="flex items-center gap-3 rounded-xl px-2 py-2">
      <IconBadge icon={getIcon(c.icon)} color={c.color} size="sm" />
      <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{c.name}</span>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${c.name}`}>
            <MoreHorizontal className="size-[18px]" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setEditor((s) => ({ open: true, category: c, key: s.key + 1 }))}>
            <Pencil /> Edit
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() =>
              runAction(async () => {
                await setCategoryArchived(c.id, !c.archived)
                toast(c.archived ? `${c.name} restored` : `${c.name} archived — hidden from pickers, history kept`)
              })
            }
          >
            {c.archived ? <ArchiveRestore /> : <Archive />} {c.archived ? 'Restore' : 'Archive'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {c.systemKey ? (
            <DropdownMenuLabel className="max-w-56 font-normal">Built-in categories can be archived, not deleted.</DropdownMenuLabel>
          ) : (
            <DropdownMenuItem
              destructive
              onSelect={() => runAction(async () => setToDelete({ category: c, usage: await countCategoryUsage(c.id) }))}
            >
              <Trash2 /> Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  return (
    <Page className="max-w-2xl">
      <PageHeader
        title="Categories"
        subtitle="More"
        back="/more"
        actions={
          <Button size="sm" onClick={() => setEditor((s) => ({ open: true, category: undefined, key: s.key + 1 }))}>
            <Plus /> Add
          </Button>
        }
      />
      <Segmented
        className="mb-4"
        value={kind}
        onValueChange={setKind}
        options={[
          { value: 'expense', label: 'Expense' },
          { value: 'income', label: 'Income' },
        ]}
      />
      <Card className="p-1.5">{active.map(row)}</Card>
      {archived.length > 0 && (
        <section className="mt-6">
          <SectionTitle title="Archived" />
          <Card className="p-1.5 opacity-75">{archived.map(row)}</Card>
        </section>
      )}

      <Sheet open={editor.open} onOpenChange={(o) => setEditor((s) => ({ ...s, open: o }))}>
        <SheetContent aria-describedby={undefined}>
          <CategoryForm key={editor.key} category={editor.category} kind={kind} onDone={() => setEditor((s) => ({ ...s, open: false }))} />
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={`Delete ${toDelete?.category.name}?`}
        description={
          toDelete?.usage
            ? `${toDelete.usage} transaction${toDelete.usage === 1 ? '' : 's'} will become uncategorized and any budget for it is removed. Archiving keeps them intact.`
            : 'This category is not used by any transaction.'
        }
        confirmLabel="Delete"
        destructive
        onConfirm={async () => {
          if (!toDelete) return
          await deleteCategory(toDelete.category.id)
          toast('Category deleted')
        }}
      />
    </Page>
  )
}

const schema = z.object({
  name: z.string().trim().min(1, 'Name the category').max(40),
  icon: z.string(),
  color: z.enum(COLOR_KEYS),
})

function CategoryForm({ category, kind, onDone }: { category?: Category; kind: CategoryKind; onDone: () => void }) {
  const form = useAppForm({
    defaultValues: {
      name: category?.name ?? '',
      icon: category?.icon ?? 'circle-dashed',
      color: category?.color ?? ('indigo' as Category['color']),
    },
    validators: { onChange: schema },
    onSubmit: async ({ value }) => {
      await saveCategory({ name: value.name.trim(), icon: value.icon, color: value.color, kind: category?.kind ?? kind }, category)
      toast.success(category ? 'Category updated' : 'Category added')
      onDone()
    },
  })
  return (
    <form onSubmit={submitHandler(form)} className="flex min-h-0 flex-1 flex-col" noValidate>
      <SheetHeader>
        <SheetTitle>{category ? 'Edit category' : `New ${kind} category`}</SheetTitle>
      </SheetHeader>
      <SheetBody className="grid gap-4">
        <form.AppField name="name">{(field) => <field.TextField label="Name" placeholder="e.g. Pets" autoFocus={!category} />}</form.AppField>
        <form.Subscribe selector={(s) => s.values.color}>
          {(color) => (
            <form.Field name="icon">
              {(field) => (
                <div className="grid gap-1.5">
                  <Label>Icon</Label>
                  <div className="grid max-h-56 grid-cols-7 gap-1.5 overflow-y-auto rounded-xl border p-2">
                    {ICON_KEYS.map((key) => (
                      <button
                        key={key}
                        type="button"
                        aria-label={key}
                        aria-pressed={field.state.value === key}
                        onClick={() => field.handleChange(key)}
                        className={cn('flex justify-center rounded-xl p-0.5 ring-2 ring-transparent transition', field.state.value === key && 'ring-primary')}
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
      </SheetBody>
      <SheetFooter>
        <form.AppForm>
          <form.SubmitButton size="lg">{category ? 'Save' : 'Add category'}</form.SubmitButton>
        </form.AppForm>
      </SheetFooter>
    </form>
  )
}
