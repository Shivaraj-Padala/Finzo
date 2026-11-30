import { Logo } from './logo'

export function AppSplash() {
  return (
    <div className="flex min-h-dvh items-center justify-center bg-background">
      <Logo className="size-14 animate-pulse" />
    </div>
  )
}
