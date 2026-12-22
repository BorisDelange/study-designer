// Differs from Linkr: `PageContainer fill`, a column of the window's height whose one block scrolls.
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  /** Buttons on the title row, right-aligned (create, import, …). */
  actions?: ReactNode
  /** A back link, on the title's row before it (the page it came from). */
  back?: ReactNode
  className?: string
}

/**
 * The title block every page shares. Extracted from ListPageTemplate, which 20
 * other pages were copying by hand; use it so the page title stays one decision
 * rather than one per screen.
 */
export function PageHeader({ title, description, actions, back, className }: PageHeaderProps) {
  return (
    <div className={className}>
      <div className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-3">
            {back && <div className="flex shrink-0 items-center border-r border-border pr-3">{back}</div>}
            <h1 className="min-w-0 text-2xl font-bold text-foreground">{title}</h1>
          </div>
          {description ? (
            <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
      </div>
    </div>
  )
}

/** Width and padding of a standard page's content column. */
export function PageContainer({
  children,
  width = '4xl',
  fill = false,
  className,
}: {
  children: ReactNode
  /** `wide` is for card-grid list pages, whose `CardGrid` fills it with as many columns as fit. */
  width?: '3xl' | '4xl' | '5xl' | 'wide'
  /**
   * The column takes the window's height, as a flex column, so one block of it can scroll
   * on its own (a long list in a card). A short window scrolls the page instead.
   */
  fill?: boolean
  className?: string
}) {
  return (
    <div className="h-full overflow-auto">
      <div
        className={cn(
          'mx-auto px-6 py-10',
          fill && 'flex h-full min-h-[36rem] flex-col',
          width === '3xl' && 'max-w-3xl',
          width === '4xl' && 'max-w-4xl',
          width === '5xl' && 'max-w-5xl',
          width === 'wide' && 'max-w-[96rem]',
          className,
        )}
      >
        {children}
      </div>
    </div>
  )
}
