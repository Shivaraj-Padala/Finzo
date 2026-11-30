import { Link } from '@tanstack/react-router'
import { Compass } from 'lucide-react'
import { EmptyState, Page } from '@/components/shared/page'
import { Button } from '@/components/ui/button'

export function NotFoundPage() {
  return (
    <Page className="flex min-h-[70dvh] items-center justify-center">
      <EmptyState
        icon={Compass}
        title="Page not found"
        description="The page you're looking for doesn't exist or has moved."
        action={
          <Button asChild>
            <Link to="/">Back to home</Link>
          </Button>
        }
      />
    </Page>
  )
}
