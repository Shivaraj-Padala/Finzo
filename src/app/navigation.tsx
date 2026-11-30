import * as React from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import {
  ArrowLeftRight,
  ChartPie,
  CircleEllipsis,
  House,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Sun,
  Target,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTheme, type ThemePreference } from '@/features/theme/theme-provider'
import { useTransactionSheet } from '@/features/transactions/transaction-sheet'
import { cn } from '@/lib/utils'
import { Logo } from './logo'

interface NavItem {
  to: '/' | '/transactions' | '/insights' | '/plans' | '/more'
  label: string
  icon: LucideIcon
}

export const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: House },
  { to: '/transactions', label: 'Transactions', icon: ArrowLeftRight },
  { to: '/insights', label: 'Insights', icon: ChartPie },
  { to: '/plans', label: 'Plans', icon: Target },
  { to: '/more', label: 'More', icon: CircleEllipsis },
]

function useIsActive() {
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  return (to: string) => (to === '/' ? pathname === '/' : pathname === to || pathname.startsWith(`${to}/`))
}

export function BottomNav() {
  const isActive = useIsActive()
  return (
    <nav
      aria-label="Primary"
      className="vt-bottom-nav fixed inset-x-0 bottom-0 z-40 border-t bg-card/85 pb-safe backdrop-blur-xl backdrop-saturate-150 lg:hidden"
    >
      <ul className="mx-auto flex h-16 max-w-xl items-stretch px-1">
        {NAV_ITEMS.map((item) => {
          const active = isActive(item.to)
          const Icon = item.icon
          return (
            <li key={item.to} className="flex-1">
              <Link
                to={item.to}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group flex h-full flex-col items-center justify-center gap-0.5 text-[10.5px] font-medium transition-colors',
                  active ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <span
                  className={cn(
                    'flex h-7 w-12 items-center justify-center rounded-full transition-all duration-200',
                    active ? 'bg-primary-soft' : 'group-active:scale-90',
                  )}
                >
                  <Icon className="size-[21px]" strokeWidth={active ? 2.2 : 1.9} />
                </span>
                {item.label}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}

export function AddFab() {
  const { openTransaction } = useTransactionSheet()
  return (
    <button
      type="button"
      aria-label="Add transaction"
      onClick={() => openTransaction({ type: 'expense' })}
      className="fixed right-4 bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 flex size-14 items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-float transition-transform duration-150 hover:bg-primary/90 active:scale-90 lg:hidden"
      style={{ viewTransitionName: 'fab' }}
    >
      <Plus className="size-7" strokeWidth={2.3} />
    </button>
  )
}

const SIDEBAR_KEY = 'finzo-sidebar-collapsed'

export function Sidebar() {
  const isActive = useIsActive()
  const { openTransaction } = useTransactionSheet()
  const [collapsed, setCollapsed] = React.useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_KEY) === '1'
    } catch {
      return false
    }
  })
  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(SIDEBAR_KEY, c ? '0' : '1')
      } catch {
        // ignore
      }
      return !c
    })
  }

  return (
    <aside
      className={cn(
        'vt-sidebar sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-card/60 py-5 transition-[width] duration-300 ease-out lg:flex',
        collapsed ? 'w-[76px] px-3' : 'w-64 px-4',
      )}
    >
      <Link to="/" className={cn('mb-6 flex items-center gap-2.5', collapsed ? 'justify-center' : 'px-1.5')}>
        <Logo className="size-9" />
        {!collapsed && <span className="text-lg font-bold tracking-tight">Finzo</span>}
      </Link>

      <Button
        onClick={() => openTransaction({ type: 'expense' })}
        className={cn('mb-5 shadow-soft', collapsed ? 'size-12 self-center rounded-2xl px-0' : 'w-full')}
        aria-label="Add transaction"
      >
        <Plus className="size-5" />
        {!collapsed && 'Add transaction'}
      </Button>

      <nav aria-label="Primary" className="flex-1">
        <ul className="grid gap-1">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.to)
            const Icon = item.icon
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  title={collapsed ? item.label : undefined}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors',
                    collapsed ? 'justify-center' : 'px-3',
                    active
                      ? 'bg-primary-soft text-primary'
                      : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <Icon className="size-5 shrink-0" strokeWidth={active ? 2.2 : 1.9} />
                  {!collapsed && item.label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className={cn('flex gap-1', collapsed ? 'flex-col items-center' : 'items-center justify-between')}>
        <ThemeCycleButton />
        <Button variant="ghost" size="icon" onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
          {collapsed ? <PanelLeftOpen className="size-5" /> : <PanelLeftClose className="size-5" />}
        </Button>
      </div>
    </aside>
  )
}

const THEME_ORDER: ThemePreference[] = ['system', 'light', 'dark']
const THEME_ICON: Record<ThemePreference, LucideIcon> = { system: Monitor, light: Sun, dark: Moon }

export function ThemeCycleButton() {
  const { preference, setPreference } = useTheme()
  const Icon = THEME_ICON[preference]
  const next = THEME_ORDER[(THEME_ORDER.indexOf(preference) + 1) % THEME_ORDER.length]
  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={() => setPreference(next)}
      aria-label={`Theme: ${preference}. Switch to ${next}`}
      title={`Theme: ${preference}`}
    >
      <Icon className="size-5" />
    </Button>
  )
}
