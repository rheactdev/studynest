import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

export default function SidebarCheckbox({
  isCompleted,
  isSelected,
}: {
  isCompleted: boolean
  isSelected: boolean
}) {
  return (
    <Checkbox
      disabled
      checked={isCompleted}
      className={cn(
        // An empty box takes the row's text color for its border. A checked box is filled green,
        // with the border blended in except on the selected row, where it stays dark.
        'pointer-events-none border-2 border-current bg-transparent shadow-none hover:translate-x-0 hover:translate-y-0',
        'data-[state=checked]:bg-success data-[state=checked]:text-success-foreground',
        !isSelected && 'data-[state=checked]:border-success',
      )}
    />
  )
}
