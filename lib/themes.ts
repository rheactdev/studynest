// The color themes the admin can pick from. Each id matches a [data-theme='…'] block in
// app/globals.css.
export const themes = [
  { id: 'default', name: 'StudyNest' },
  { id: 'forest', name: 'Forest' },
] as const

export type ThemeId = (typeof themes)[number]['id']

export const defaultThemeId: ThemeId = 'default'

export function isThemeId(value: unknown): value is ThemeId {
  return themes.some((theme) => theme.id === value)
}
