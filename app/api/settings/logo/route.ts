import { NextRequest, NextResponse } from 'next/server'
import { isLogoId } from '@/lib/logos'
import { setLogo } from '@/lib/server/settings'

export const runtime = 'nodejs'

export async function PUT(request: NextRequest) {
  try {
    const { logo } = await request.json()
    if (!isLogoId(logo)) {
      return NextResponse.json({ error: 'Unknown logo' }, { status: 400 })
    }

    setLogo(logo)
    return NextResponse.json({ success: true, logo })
  } catch (error) {
    console.error(error)
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 })
  }
}
