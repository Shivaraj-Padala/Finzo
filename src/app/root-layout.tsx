import { Outlet } from '@tanstack/react-router'
import { Toaster } from 'sonner'
import { PaymentSheetProvider } from '@/features/plans/payment-sheet'
import { useTheme } from '@/features/theme/theme-provider'
import { TransactionSheetProvider } from '@/features/transactions/transaction-sheet'
import { LaunchActions, ReminderNotifier } from './background-tasks'
import { AddFab, BottomNav, Sidebar } from './navigation'
import { PwaUpdater } from './pwa'

export function RootLayout() {
  const { resolved } = useTheme()
  return (
    <TransactionSheetProvider>
      <PaymentSheetProvider>
        <div className="min-h-dvh lg:flex">
          <Sidebar />
          <main className="min-w-0 flex-1">
            <Outlet />
          </main>
          <AddFab />
          <BottomNav />
        </div>
        <LaunchActions />
        <ReminderNotifier />
        <PwaUpdater />
        <Toaster
          theme={resolved}
          position="top-center"
          offset={16}
          mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 10px)' }}
          toastOptions={{
            classNames: {
              toast: '!rounded-2xl !border !border-border !bg-popover !text-popover-foreground !shadow-float',
              description: '!text-muted-foreground',
              actionButton: '!rounded-lg !bg-primary !text-primary-foreground !font-medium',
            },
          }}
        />
      </PaymentSheetProvider>
    </TransactionSheetProvider>
  )
}
