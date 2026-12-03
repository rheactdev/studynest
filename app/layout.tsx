import type { Metadata } from 'next'
import { Bebas_Neue, DM_Mono, Outfit } from 'next/font/google'
import { connection } from 'next/server'
import { getLogoById } from '@/lib/logos'
import { getLogo, getTheme } from '@/lib/server/settings'
import './globals.css'
import { cn } from '@/lib/utils'
import { SiteHeader } from '@/components/site-header'
import { FooterMinimal } from '@/components/blocks/footer'

const bebasNeue = Bebas_Neue({
  subsets: ['latin'],
  weight: '400',
  variable: '--font-bebas-neue',
})

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
})

const dmMono = DM_Mono({
  subsets: ['latin'],
  weight: ['300', '400', '500'],
  variable: '--font-dm-mono',
})

// The favicon is the logo picked in admin, like the header.
export async function generateMetadata(): Promise<Metadata> {
  await connection()
  const logo = getLogoById(getLogo())

  return {
    title: 'StudyNest',
    description: 'A local-first course video player.',
    icons: { icon: logo.src },
  }
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  // The theme and logo are saved settings, so render at request time instead of reading the
  // database during the build.
  await connection()
  const theme = getTheme()
  const logo = getLogoById(getLogo())

  return (
    <html
      lang="en"
      data-theme={theme}
      className={cn(
        'dark h-full antialiased font-sans',
        bebasNeue.variable,
        outfit.variable,
        dmMono.variable,
      )}
    >
      <body className="min-h-full flex flex-col">
        <SiteHeader logoSrc={logo.src} />
        <div className="flex-1">{children}</div>
        {/* <FooterMinimal
          links={[{ label: 'GitHub', href: '/' }]}
          copyright="All course materials shown here are from Open Yale Courses and are made available under the Creative Commons BY-NC-SA 3.0 license terms"
          logo="Studynest"
        ></FooterMinimal> */}
        <footer className="border-t-3 border-foreground bg-background px-4 py-3 font-mono text-[11px] font-bold uppercase leading-relaxed text-muted-foreground sm:px-6 lg:px-8 text-center">
          © {new Date().getFullYear()} StudyNest ·{' '}
          <a
            className="text-foreground underline decoration-2 underline-offset-4"
            href="https://github.com/rheactdev/studynest"
            rel="noreferrer"
            target="_blank"
          >
            GitHub
          </a>
        </footer>
      </body>
    </html>
  )
}
