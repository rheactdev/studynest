import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'
import { PaperclipIcon } from 'lucide-react'
import { AttachmentRecord } from '@/lib/server/types'
import { SerializedAttachment } from '@/lib/server/serialize'
import Link from 'next/link'
import { cn } from '@/lib/utils'

export default function AttachmentPopover({
  attachments,
  className,
}: {
  attachments: SerializedAttachment[]
  className?: string
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          aria-label="Attachments"
          className={cn(
            'flex cursor-pointer items-center justify-center px-4 transition-opacity hover:opacity-70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            className,
          )}
          type="button"
        >
          <PaperclipIcon className="size-6" />
        </button>
      </PopoverTrigger>
      <PopoverContent>
        {attachments.map((attachment) => {
          return (
            <Link
              key={attachment.id}
              href={`/media/attachments/${attachment.id}`}
              className="cursor-pointer
"
            >
              <Button variant="link" className="cursor-pointer">
                {attachment.name}
              </Button>
            </Link>
          )
        })}
      </PopoverContent>
    </Popover>
  )
}
