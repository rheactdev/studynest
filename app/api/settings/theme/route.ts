import { NextRequest, NextResponse } from 'next/server'
import { setTheme } from '@/lib/server/settings'
import { isThemeId } from '@/lib/themes'

export const runtime = 'nodejs'

export async function PUT(request: NextRequest) {
  try {
    const { theme } = await request.json()
    if (!isThemeId(theme)) {
      return NextResponse.json({ error: 'Unknown theme' }, { status: 400 })
    }

    setTheme(theme)
    return NextResponse.json({ success: true, theme })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
