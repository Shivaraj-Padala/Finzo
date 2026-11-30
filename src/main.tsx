import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { AppErrorBoundary } from '@/app/error-boundary'
import { RefDataProvider } from '@/features/data/ref-data'
import { ThemeProvider } from '@/features/theme/theme-provider'
import { router } from './router'
import './index.css'

// Ask the browser to keep IndexedDB data even under storage pressure (local-first app).
void navigator.storage?.persist?.().catch(() => {})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <AppErrorBoundary>
        <RefDataProvider>
          <RouterProvider router={router} />
        </RefDataProvider>
      </AppErrorBoundary>
    </ThemeProvider>
  </StrictMode>,
)
