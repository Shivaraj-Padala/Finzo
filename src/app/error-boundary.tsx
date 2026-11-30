import * as React from 'react'
import { Link, type ErrorComponentProps } from '@tanstack/react-router'
import { RotateCw, TriangleAlert } from 'lucide-react'
import { EmptyState, Page } from '@/components/shared/page'
import { Button } from '@/components/ui/button'
import { Logo } from './logo'

const STORAGE_ERRORS = new Set(['OpenFailedError', 'DatabaseClosedError', 'MissingAPIError', 'InvalidStateError', 'VersionError', 'UnknownError'])

function isStorageError(error: unknown) {
  return STORAGE_ERRORS.has((error as { name?: string } | null)?.name ?? '')
}

/** Last-resort boundary around the whole app (e.g. IndexedDB can't be opened), so users never see a blank screen. */
export class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: unknown }> {
  override state: { error: unknown } = { error: null }

  static getDerivedStateFromError(error: unknown) {
    return { error }
  }

  override componentDidCatch(error: unknown) {
    console.error(error)
  }

  override render() {
    if (!this.state.error) return this.props.children
    const storage = isStorageError(this.state.error)
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center text-foreground">
        <Logo className="size-12" />
        <div className="max-w-sm space-y-1.5">
          <h1 className="text-lg font-semibold">{storage ? "Finzo can't open its storage" : 'Something went wrong'}</h1>
          <p className="text-sm text-muted-foreground">
            {storage
              ? 'Your data is kept in this browser. Private browsing, blocked site data or low disk space can prevent access. Your existing data has not been changed.'
              : 'An unexpected error stopped the app. Your data is safe on this device.'}
          </p>
        </div>
        <Button onClick={() => window.location.reload()}>
          <RotateCw /> Reload
        </Button>
      </div>
    )
  }
}

/** Route-level error page: keeps navigation usable and offers a reload (also covers stale code after an update). */
export function RouteErrorPage({ error, reset }: ErrorComponentProps) {
  const isChunk = /dynamically imported module|Importing a module script failed|Failed to fetch/i.test(String((error as Error)?.message))
  React.useEffect(() => {
    console.error(error)
  }, [error])
  return (
    <Page className="flex min-h-[70dvh] items-center justify-center">
      <EmptyState
        icon={TriangleAlert}
        title={isChunk ? 'A newer version is available' : "This page couldn't be shown"}
        description={isChunk ? 'Reload to get the latest version of Finzo.' : 'Your data is safe. Try again, or go back to the overview.'}
        action={
          <div className="flex flex-wrap justify-center gap-2">
            <Button onClick={() => (isChunk ? window.location.reload() : reset())}>
              <RotateCw /> {isChunk ? 'Reload' : 'Try again'}
            </Button>
            {!isChunk && (
              <Button variant="outline" asChild>
                <Link to="/">Go to overview</Link>
              </Button>
            )}
          </div>
        }
      />
    </Page>
  )
}
