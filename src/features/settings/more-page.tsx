import * as React from 'react'
import { Link } from '@tanstack/react-router'
import {
  BellRing,
  ChevronRight,
  CloudOff,
  Download,
  HardDrive,
  Monitor,
  Moon,
  Share,
  Shapes,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  WalletCards,
  Wifi,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { useInstallPrompt, useOnlineStatus } from '@/app/pwa'
import { Logo } from '@/app/logo'
import { Page, PageHeader, SectionTitle } from '@/components/shared/page'
import { ConfirmDialog } from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/misc'
import { Segmented } from '@/components/ui/segmented'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useRefData } from '@/features/data/ref-data'
import { useTheme, type ThemePreference } from '@/features/theme/theme-provider'
import { MAX_BACKUP_BYTES } from '@/db/backup'
import { todayISO } from '@/lib/dates'
import { reportError, runAction } from '@/lib/report-error'
import { CURRENCIES } from '@/lib/money'
import { downloadFile } from '@/lib/utils'
import { exportBackup, importBackup, loadSampleData, resetAllData, updateSettings } from './data-management'

export function MorePage() {
  const { settings, accounts, categories, paymentMethods } = useRefData()
  const { preference, setPreference } = useTheme()
  const online = useOnlineStatus()
  const { canInstall, install, standalone, isIos } = useInstallPrompt()
  const [name, setName] = React.useState(settings.name)
  const [syncedName, setSyncedName] = React.useState(settings.name)
  // Keep the field in step with stored settings (e.g. after a restore), so blurring never writes a stale name back.
  if (settings.name !== syncedName) {
    setSyncedName(settings.name)
    setName(settings.name)
  }
  const [confirm, setConfirm] = React.useState<'sample' | 'erase' | 'import' | null>(null)
  const [pendingImport, setPendingImport] = React.useState<string | null>(null)
  const [persisted, setPersisted] = React.useState<boolean | null>(null)
  const fileRef = React.useRef<HTMLInputElement>(null)

  React.useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted).catch(() => setPersisted(null))
  }, [])

  const saveName = () => {
    const trimmed = name.trim().slice(0, 40)
    if (trimmed === settings.name) return
    runAction(async () => {
      await updateSettings({ name: trimmed })
      toast.success('Name saved')
    })
  }

  const toggleReminders = async (enabled: boolean) => {
    if (enabled) {
      if (!('Notification' in window)) {
        toast.error('Notifications are not supported on this device/browser')
        return
      }
      const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
      if (permission !== 'granted') {
        toast.error('Notification permission was not granted')
        return
      }
    }
    await updateSettings({ remindersEnabled: enabled })
    toast(enabled ? 'Reminders on — you’ll get a daily summary when payments are due' : 'Reminders off')
  }

  return (
    <Page className="max-w-2xl">
      <PageHeader title="More" subtitle="Settings & data" />

      <Card className="flex items-center gap-4 p-4">
        <Logo className="size-12" />
        <div className="min-w-0 flex-1">
          <label htmlFor="profile-name" className="text-[12.5px] text-muted-foreground">
            Your name
          </label>
          <Input
            id="profile-name"
            value={name}
            placeholder="Add your name"
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            onBlur={saveName}
            onKeyDown={(e) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
            className="mt-1 h-10"
          />
        </div>
      </Card>

      <SectionTitle title="Manage" className="mt-6" />
      <Card className="divide-y p-0">
        <NavRow to="/more/accounts" icon={WalletCards} title="Accounts & cards" hint={`${accounts.filter((a) => !a.archived).length} active`} />
        <NavRow to="/more/categories" icon={Shapes} title="Categories" hint={`${categories.filter((c) => !c.archived).length} categories`} />
        <NavRow to="/more/payment-methods" icon={Smartphone} title="Payment methods" hint={`${paymentMethods.filter((m) => !m.archived).length} methods`} />
      </Card>

      <SectionTitle title="Preferences" className="mt-6" />
      <Card className="divide-y p-0">
        <div className="grid gap-2.5 px-4 py-3.5">
          <span className="text-[15px] font-medium">Theme</span>
          <Segmented<ThemePreference>
            aria-label="Theme"
            value={preference}
            onValueChange={setPreference}
            options={[
              { value: 'system', label: 'System', icon: Monitor },
              { value: 'light', label: 'Light', icon: Sun },
              { value: 'dark', label: 'Dark', icon: Moon },
            ]}
          />
        </div>
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div>
            <p className="text-[15px] font-medium">Currency</p>
            <p className="text-[12.5px] text-muted-foreground">Used to display all amounts</p>
          </div>
          <Select
            value={settings.currency}
            onValueChange={(v) =>
              runAction(async () => {
                await updateSettings({ currency: v })
                toast.success(`Currency set to ${v}`)
              })
            }
          >
            <SelectTrigger className="w-40" aria-label="Currency">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {CURRENCIES.map((c) => (
                <SelectItem key={c.code} value={c.code}>
                  {c.code} · {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <div className="flex items-start gap-3">
            <BellRing className="mt-0.5 size-5 text-muted-foreground" />
            <div>
              <p className="text-[15px] font-medium">Payment reminders</p>
              <p className="text-[12.5px] text-muted-foreground">On-device notification when bills, EMIs or card dues need attention</p>
            </div>
          </div>
          <Switch checked={settings.remindersEnabled} onCheckedChange={(v) => runAction(() => toggleReminders(v))} aria-label="Payment reminders" />
        </div>
      </Card>

      <SectionTitle title="Your data" className="mt-6" />
      <Card className="divide-y p-0">
        <ActionRow
          icon={Download}
          title="Export backup"
          hint="A JSON file of everything — it isn't encrypted, so keep it somewhere private"
          onClick={() =>
            runAction(async () => {
              const json = await exportBackup()
              downloadFile(`finzo-backup-${todayISO()}.json`, json)
              toast.success('Backup downloaded')
            }, "Couldn't create the backup. Please try again.")
          }
        />
        <ActionRow icon={Upload} title="Restore from backup" hint="Replaces current data with a backup file" onClick={() => fileRef.current?.click()} />
        <ActionRow icon={Sparkles} title="Load sample data" hint="Explore Finzo with a realistic example household" onClick={() => setConfirm('sample')} />
        <ActionRow icon={Trash2} title="Erase all data" hint="Start fresh on this device" destructive onClick={() => setConfirm('erase')} />
      </Card>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (!file) return
          if (file.size > MAX_BACKUP_BYTES) {
            toast.error('This file is too large to be a Finzo backup.')
            return
          }
          runAction(async () => {
            setPendingImport(await file.text())
            setConfirm('import')
          }, "Couldn't read that file.")
        }}
      />

      <SectionTitle title="App" className="mt-6" />
      <Card className="divide-y p-0">
        <div className="flex items-center gap-3 px-4 py-3.5">
          {online ? <Wifi className="size-5 text-income" /> : <CloudOff className="size-5 text-warning" />}
          <div className="flex-1">
            <p className="text-[15px] font-medium">{online ? 'Online' : 'Offline'}</p>
            <p className="text-[12.5px] text-muted-foreground">Finzo works fully offline — your data never leaves this device</p>
          </div>
        </div>
        <div className="flex items-center gap-3 px-4 py-3.5">
          <HardDrive className="size-5 text-muted-foreground" />
          <div className="flex-1">
            <p className="text-[15px] font-medium">Local storage</p>
            <p className="text-[12.5px] text-muted-foreground">
              {persisted ? 'Persistent — protected from automatic cleanup' : 'Best-effort — export backups regularly'}
            </p>
          </div>
        </div>
        {!standalone && (canInstall || isIos) && (
          <div className="flex items-center gap-3 px-4 py-3.5">
            <Smartphone className="size-5 text-primary" />
            <div className="flex-1">
              <p className="text-[15px] font-medium">Install Finzo</p>
              <p className="text-[12.5px] text-muted-foreground">
                {canInstall ? 'Add to your home screen for a full-screen, app-like experience' : (
                  <>
                    In Safari tap <Share className="inline size-3.5 align-[-2px]" /> Share, then “Add to Home Screen”
                  </>
                )}
              </p>
            </div>
            {canInstall && (
              <Button size="sm" onClick={() => void install()}>
                Install
              </Button>
            )}
          </div>
        )}
        <div className="px-4 py-3.5 text-[12.5px] text-muted-foreground">Finzo · version {__APP_VERSION__}</div>
      </Card>

      <ConfirmDialog
        open={confirm === 'sample'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Load sample data?"
        description="This replaces everything currently stored on this device with example data. Export a backup first if you want to keep your data."
        confirmLabel="Load sample data"
        destructive
        onConfirm={async () => {
          await loadSampleData()
          toast.success('Sample data loaded')
        }}
      />
      <ConfirmDialog
        open={confirm === 'erase'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Erase all data?"
        description="All transactions, plans, accounts and goals on this device will be permanently deleted. This can't be undone."
        confirmLabel="Erase everything"
        destructive
        onConfirm={async () => {
          await resetAllData()
          toast('All data erased')
        }}
      />
      <ConfirmDialog
        open={confirm === 'import'}
        onOpenChange={(o) => {
          if (!o) {
            setConfirm(null)
            setPendingImport(null)
          }
        }}
        title="Restore this backup?"
        description="Your current data will be replaced with the contents of the backup file."
        confirmLabel="Restore"
        destructive
        onConfirm={async () => {
          if (!pendingImport) return
          try {
            const { transactions } = await importBackup(pendingImport)
            toast.success(`Backup restored — ${transactions} transactions`)
          } catch (err) {
            // Validation problems are explained; anything else is generic. Nothing was changed either way.
            reportError(err, "Couldn't restore this backup. Your current data hasn't been changed.")
          } finally {
            setPendingImport(null)
          }
        }}
      />
    </Page>
  )
}

function NavRow({
  to,
  icon: Icon,
  title,
  hint,
}: {
  to: '/more/accounts' | '/more/categories' | '/more/payment-methods'
  icon: LucideIcon
  title: string
  hint: string
}) {
  return (
    <Link to={to} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-accent/50">
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary-soft text-primary">
        <Icon className="size-[18px]" />
      </span>
      <span className="flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        <span className="block text-[12.5px] text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </Link>
  )
}

function ActionRow({
  icon: Icon,
  title,
  hint,
  onClick,
  destructive,
}: {
  icon: LucideIcon
  title: string
  hint: string
  onClick: () => unknown
  destructive?: boolean
}) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-accent/50">
      <Icon className={destructive ? 'size-5 text-destructive' : 'size-5 text-muted-foreground'} />
      <span className="flex-1">
        <span className={destructive ? 'block text-[15px] font-medium text-destructive' : 'block text-[15px] font-medium'}>{title}</span>
        <span className="block text-[12.5px] text-muted-foreground">{hint}</span>
      </span>
    </button>
  )
}
