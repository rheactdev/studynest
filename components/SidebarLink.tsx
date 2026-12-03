'use client'
import Link from 'next/link'
import { cn } from '@/lib/utils'
import { sidebarItemVariants } from '@/components/ui/sidebar'
import SidebarCheckbox from './SidebarCheckbox'
import AttachmentPopover from './AttachmentPopover'
import { SerializedAttachment } from '@/lib/server/serialize'

type SidebarLinkProps = React.ComponentProps<typeof Link> & {
  icon?: React.ReactNode
  trailingIcon?: React.ReactNode
  variant?: 'default' | 'active'
  className?: string
  children: React.ReactNode
}

export function SidebarLink({
  href,
  icon,
  trailingIcon,
  variant = 'default',
  className,
  children,
  ...props
}: SidebarLinkProps) {
  const isCollapsed = false

  return (
    <Link
      href={href}
      className={cn(
        sidebarItemVariants({ variant }),
        'w-full',
        isCollapsed && 'justify-center px-2',
        className,
      )}
      {...props}
    >
      {icon && <span className="shrink-0">{icon}</span>}

      {!isCollapsed && (
        <div className="flex gap-6 items-center">
          {trailingIcon && <span className="ml-auto shrink-0">{trailingIcon}</span>}
          <span className="min-w-0">{children}</span>
        </div>
      )}
    </Link>
  )
}

type LessonRowProps = {
  href: string
  title: string
  isSelected: boolean
  isCompleted: boolean
  attachments?: SerializedAttachment[]
}

export const SidebarRowLink = ({
  href,
  title,
  isSelected,
  isCompleted,
  attachments,
}: LessonRowProps) => {
  const hasAttachments = attachments && attachments.length > 0

  // The row's lines use its text color at low opacity, so they read gray on dark rows and dark on
  // the accent-colored selected row.
  return (
    <li
      className={cn(
        'group relative flex items-stretch border-b border-current/20 last:border-b-0 transition-colors',
        isSelected ? 'bg-accent text-accent-foreground' : 'hover:bg-muted',
      )}
    >
      {/* Clickable area linking to the lesson page */}
      <Link href={href} className="flex flex-1 items-stretch min-w-0">
        <div className="flex px-4 shrink-0 items-center justify-center border-r border-current/20 py-4">
          <SidebarCheckbox isSelected={isSelected} isCompleted={isCompleted} />
        </div>
        <div className="flex min-w-0 flex-1 items-center px-4 py-4">
          <span className="line-clamp-2">{title}</span>
        </div>
      </Link>

      {/* Attachment area rendered outside the row Link */}
      {hasAttachments ? (
        <div className="relative z-20 flex shrink-0 border-l border-current/20">
          <AttachmentPopover
            attachments={attachments}
            className={isSelected ? 'text-accent-foreground' : 'text-accent'}
          />
        </div>
      ) : null}
    </li>
  )
}
