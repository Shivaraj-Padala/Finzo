import * as React from 'react'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

const STORAGE_KEY = 'finzo-theme'
const THEME_COLORS: Record<ResolvedTheme, string> = { light: '#f8f9fc', dark: '#0b0e15' }

interface ThemeContextValue {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (pref: ThemePreference) => void
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null)

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === 'light' || v === 'dark' || v === 'system') return v
  } catch {
    // storage unavailable
  }
  return 'system'
}

const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

function applyTheme(resolved: ResolvedTheme, preference: ThemePreference) {
  const root = document.documentElement
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
  // Keep the browser/OS chrome (status bar, task switcher) in sync.
  const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
  metas.forEach((meta) => {
    const media = meta.getAttribute('media') ?? ''
    if (preference === 'system') {
      meta.content = media.includes('dark') ? THEME_COLORS.dark : THEME_COLORS.light
    } else {
      meta.content = THEME_COLORS[resolved]
    }
  })
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = React.useState<ThemePreference>(readPreference)
  const [systemDark, setSystemDark] = React.useState(() => darkQuery().matches)

  // Follow device theme changes live.
  React.useEffect(() => {
    const mql = darkQuery()
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mql.addEventListener('change', onChange)
    return () => mql.removeEventListener('change', onChange)
  }, [])

  const resolved: ResolvedTheme = preference === 'system' ? (systemDark ? 'dark' : 'light') : preference

  React.useEffect(() => {
    applyTheme(resolved, preference)
  }, [resolved, preference])

  const setPreference = React.useCallback((pref: ThemePreference) => {
    setPreferenceState(pref)
    try {
      localStorage.setItem(STORAGE_KEY, pref)
    } catch {
      // ignore
    }
  }, [])

  return <ThemeContext value={{ preference, resolved, setPreference }}>{children}</ThemeContext>
}

export function useTheme() {
  const ctx = React.use(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used within ThemeProvider')
  return ctx
}
