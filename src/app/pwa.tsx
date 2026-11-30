import * as React from 'react'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { toast } from 'sonner'

let updateTimer: number | undefined

/** Registers the service worker and surfaces "offline ready" / "update available". */
export function PwaUpdater() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration || updateTimer !== undefined) return
      // Check for updates hourly while the app stays open (once per page, even if registration reports twice).
      updateTimer = window.setInterval(() => void registration.update().catch(() => {}), 60 * 60 * 1000)
    },
  })

  React.useEffect(() => {
    if (!offlineReady) return
    toast.success('Finzo is ready to work offline')
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady])

  React.useEffect(() => {
    if (!needRefresh) return
    toast('A new version of Finzo is available', {
      id: 'pwa-update',
      duration: Number.POSITIVE_INFINITY,
      action: { label: 'Update', onClick: () => void updateServiceWorker(true) },
      onDismiss: () => setNeedRefresh(false),
    })
  }, [needRefresh, setNeedRefresh, updateServiceWorker])

  return null
}

// ---------- install prompt ----------

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    emit()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    emit()
  })
}

export function isStandalone() {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function useInstallPrompt() {
  const canInstall = React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => deferredPrompt !== null,
    () => false,
  )
  const install = React.useCallback(async () => {
    if (!deferredPrompt) return false
    await deferredPrompt.prompt()
    const { outcome } = await deferredPrompt.userChoice
    deferredPrompt = null
    emit()
    return outcome === 'accepted'
  }, [])
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent)
  return { canInstall, install, standalone: isStandalone(), isIos }
}

// ---------- online status ----------

export function useOnlineStatus() {
  return React.useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb)
      window.addEventListener('offline', cb)
      return () => {
        window.removeEventListener('online', cb)
        window.removeEventListener('offline', cb)
      }
    },
    () => navigator.onLine,
    () => true,
  )
}
