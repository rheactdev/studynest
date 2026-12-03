'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { themes, type ThemeId } from '@/lib/themes'
import { cn } from '@/lib/utils'

type ThemeSelectorProps = {
  initialTheme: ThemeId
}

const swatchClassNames = ['bg-primary', 'bg-secondary', 'bg-accent', 'bg-success', 'bg-info']

// Switch the page now; the saved setting applies the theme on later page loads.
function showTheme(theme: ThemeId) {
  document.documentElement.setAttribute('data-theme', theme)
}

export function ThemeSelector({ initialTheme }: ThemeSelectorProps) {
  const router = useRouter()
  const [theme, setTheme] = useState(initialTheme)
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle')

  function selectTheme(nextTheme: ThemeId) {
    if (nextTheme === theme) return

    const previousTheme = theme
    setTheme(nextTheme)
    showTheme(nextTheme)
    setStatus('saving')

    fetch('/api/settings/theme', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ theme: nextTheme }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to save theme')
        setStatus('idle')
        router.refresh()
      })
      .catch(() => {
        setTheme(previousTheme)
        showTheme(previousTheme)
        setStatus('error')
      })
  }

  return (
    <Card className="mb-8 border-3 border-foreground bg-card shadow-[4px_4px_0px_hsl(var(--shadow-color))]">
      <CardHeader className="border-b-3 border-foreground">
        <CardTitle className="font-heading tracking-wide uppercase">Theme</CardTitle>
        <CardDescription>Pick the color theme for the whole app.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          {themes.map((option) => {
            const isSelected = option.id === theme

            return (
              // Each card carries its own data-theme, so it previews that theme's colors.
              <button
                aria-pressed={isSelected}
                className={cn(
                  'flex cursor-pointer flex-col gap-3 border-3 border-foreground bg-background p-4 text-left text-foreground transition-all duration-200 disabled:cursor-wait',
                  isSelected
                    ? 'translate-x-[4px] translate-y-[4px] shadow-none'
                    : 'shadow-[4px_4px_0px_hsl(var(--shadow-color))] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_hsl(var(--shadow-color))]',
                )}
                data-theme={option.id}
                disabled={status === 'saving'}
                key={option.id}
                onClick={() => selectTheme(option.id)}
                type="button"
              >
                <span className="flex items-center justify-between gap-2 font-bold">
                  {option.name}
                  {isSelected ? (
                    <span className="flex size-6 items-center justify-center border-2 border-foreground bg-primary text-primary-foreground">
                      <Check aria-hidden="true" className="size-4 stroke-[3]" />
                    </span>
                  ) : null}
                </span>
                <span aria-hidden="true" className="flex h-8 border-3 border-foreground">
                  {swatchClassNames.map((swatchClassName) => (
                    <span className={cn('flex-1', swatchClassName)} key={swatchClassName} />
                  ))}
                </span>
              </button>
            )
          })}
        </div>

        {status === 'error' ? (
          <p className="font-mono text-xs font-bold uppercase text-destructive">
            An error occurred while saving
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
