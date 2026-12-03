'use client'

import { useState } from 'react'
import Image from 'next/image'
import { useRouter } from 'next/navigation'
import { Check } from 'lucide-react'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { logos, type LogoId } from '@/lib/logos'
import { cn } from '@/lib/utils'

type LogoSelectorProps = {
  initialLogo: LogoId
}

const logoStyles = [...new Set(logos.map((logo) => logo.style))]

export function LogoSelector({ initialLogo }: LogoSelectorProps) {
  const router = useRouter()
  const [logo, setLogo] = useState(initialLogo)
  const [status, setStatus] = useState<'idle' | 'saving' | 'error'>('idle')

  function selectLogo(nextLogo: LogoId) {
    if (nextLogo === logo) return

    const previousLogo = logo
    setLogo(nextLogo)
    setStatus('saving')

    fetch('/api/settings/logo', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ logo: nextLogo }),
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to save logo')
        setStatus('idle')
        // The header is rendered on the server, so refresh to show the new logo.
        router.refresh()
      })
      .catch(() => {
        setLogo(previousLogo)
        setStatus('error')
      })
  }

  return (
    <Card className="mb-8 border-3 border-foreground bg-card shadow-[4px_4px_0px_hsl(var(--shadow-color))]">
      <CardHeader className="border-b-3 border-foreground">
        <CardTitle className="font-heading tracking-wide uppercase">Logo</CardTitle>
        <CardDescription>Pick the logo at the top left of every page.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6 p-6">
        {logoStyles.map((style) => (
          <section className="space-y-3" key={style}>
            <h3 className="font-mono text-xs font-bold tracking-widest uppercase text-muted-foreground">
              {style}
            </h3>
            <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-7">
              {logos
                .filter((option) => option.style === style)
                .map((option) => {
                  const isSelected = option.id === logo

                  return (
                    <button
                      aria-pressed={isSelected}
                      className={cn(
                        'relative flex cursor-pointer flex-col items-center gap-2 border-3 border-foreground bg-background p-3 text-sm font-bold text-foreground transition-all duration-200 disabled:cursor-wait',
                        isSelected
                          ? 'translate-x-[4px] translate-y-[4px] bg-muted shadow-none'
                          : 'shadow-[4px_4px_0px_hsl(var(--shadow-color))] hover:translate-x-[2px] hover:translate-y-[2px] hover:shadow-[2px_2px_0px_hsl(var(--shadow-color))]',
                      )}
                      disabled={status === 'saving'}
                      key={option.id}
                      onClick={() => selectLogo(option.id)}
                      type="button"
                    >
                      {isSelected ? (
                        <span className="absolute top-1 right-1 flex size-5 items-center justify-center border-2 border-foreground bg-primary text-primary-foreground">
                          <Check aria-hidden="true" className="size-3.5 stroke-[3]" />
                        </span>
                      ) : null}
                      <Image alt="" className="size-12" height={48} src={option.src} width={48} />
                      {option.name}
                    </button>
                  )
                })}
            </div>
          </section>
        ))}

        {status === 'error' ? (
          <p className="font-mono text-xs font-bold uppercase text-destructive">
            An error occurred while saving
          </p>
        ) : null}
      </CardContent>
    </Card>
  )
}
