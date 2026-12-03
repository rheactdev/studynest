import { Sidebar, SidebarProvider, SidebarInset } from '@/components/ui/sidebar'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { ListVideo, NotebookText } from 'lucide-react'

import type { AttachmentRecord, LessonRecord, SectionRecord } from '@/lib/server/types'
import { SerializedCourse } from '@/lib/server/serialize'
import { CourseSidebarAccordion } from './SidebarAccordianGroup'

interface CourseSidebarProps {
  courseName: string
  course: SerializedCourse
  sections: SectionRecord[]
  lessons: LessonRecord[]
  selectedLesson?: LessonRecord
  completedLessonIds?: number[]
  children?: React.ReactNode
  attachments?: AttachmentRecord[]
  // The selected lesson's notes, shown in the Notes tab.
  notes?: React.ReactNode
}

// Both tab panels stay mounted and are only hidden when inactive, so switching tabs keeps which
// sections are open and where the list is scrolled.
const tabPanelClassName =
  'mt-0 min-h-0 flex-1 overflow-y-auto overscroll-contain focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=inactive]:hidden'

// The active tab uses the accent color, like the current section.
const tabTriggerClassName =
  'flex-1 gap-2 border-0 py-2 text-base normal-case tracking-normal focus-visible:ring-inset focus-visible:ring-offset-0 data-[state=active]:bg-accent data-[state=active]:text-accent-foreground data-[state=inactive]:hover:bg-muted'

export default function CourseSidebar({
  sections,
  lessons,
  selectedLesson,
  course,
  completedLessonIds = [],
  children,
  attachments,
  notes,
}: CourseSidebarProps) {
  return (
    <SidebarProvider className="h-[calc(100dvh-4rem)] min-h-0 overflow-hidden">
      <SidebarInset className="min-h-0 overflow-hidden">{children}</SidebarInset>

      <Sidebar side="right" className="h-full min-h-0 max-h-none">
        <Tabs className="flex min-h-0 flex-1 flex-col" defaultValue="curriculum">
          {/* A segmented switch like BoldKit's framework toggle, flush with the sidebar: the
              sidebar and header borders frame it, with a divider between the options and the
              active option filled. */}
          <TabsList className="h-auto w-full shrink-0 border-0 border-b-3 p-0 shadow-none">
            <TabsTrigger className={tabTriggerClassName} value="curriculum">
              <ListVideo aria-hidden="true" className="size-4 stroke-[2.5]" />
              Curriculum
            </TabsTrigger>
            <TabsTrigger
              className={cn(tabTriggerClassName, 'border-l-3 border-foreground')}
              value="notes"
            >
              <NotebookText aria-hidden="true" className="size-4 stroke-[2.5]" />
              Notes
            </TabsTrigger>
          </TabsList>

          <TabsContent className={cn(tabPanelClassName, 'pb-4')} forceMount value="curriculum">
            <CourseSidebarAccordion
              sections={sections}
              lessons={lessons}
              courseSlug={course.slug}
              selectedLessonId={selectedLesson?.id}
              completedLessonIds={completedLessonIds}
              attachments={attachments}
            />
          </TabsContent>

          <TabsContent className={cn(tabPanelClassName, 'p-4')} forceMount value="notes">
            {notes ?? <p className="text-sm text-muted-foreground">This lesson has no notes.</p>}
          </TabsContent>
        </Tabs>
      </Sidebar>
    </SidebarProvider>
  )
}
