import { defaultLogoId, isLogoId, type LogoId } from '@/lib/logos'
import { defaultThemeId, isThemeId, type ThemeId } from '@/lib/themes'
import { getDb } from './db'

// The root layout reads settings on every page, so a failed read returns undefined and the
// caller falls back to its default instead of breaking the page.
function readSetting(key: string) {
  try {
    const row = getDb().prepare('SELECT value FROM settings WHERE key = ?').get(key) as
      | { value: string }
      | undefined

    return row?.value
  } catch (error) {
    console.error(`Could not read the ${key} setting`, error)
    return undefined
  }
}

function writeSetting(key: string, value: string) {
  getDb()
    .prepare(
      `
        INSERT INTO settings (key, value, updated_at)
        VALUES (?, ?, CURRENT_TIMESTAMP)
        ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP
      `,
    )
    .run(key, value)
}

export function getTheme(): ThemeId {
  const value = readSetting('theme')
  return isThemeId(value) ? value : defaultThemeId
}

export function setTheme(theme: ThemeId) {
  writeSetting('theme', theme)
}

export function getLogo(): LogoId {
  const value = readSetting('logo')
  return isLogoId(value) ? value : defaultLogoId
}

export function setLogo(logo: LogoId) {
  writeSetting('logo', logo)
}
