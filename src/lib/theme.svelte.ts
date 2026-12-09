// Theme setting: 'light' (default), 'dark', or 'auto' (follow the phone).
// Stored in localStorage; index.html applies it before first paint.

export type ThemeSetting = 'light' | 'dark' | 'auto'

const KEY = 'whist-theme'
const media = window.matchMedia('(prefers-color-scheme: dark)')

function load(): ThemeSetting {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark' || v === 'auto') return v
  } catch {
    // Storage unavailable: fall back to the default.
  }
  return 'light'
}

export const theme = $state({ setting: load(), dark: false })

function apply() {
  const dark = theme.setting === 'dark' || (theme.setting === 'auto' && media.matches)
  theme.dark = dark
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#164a30' : '#ffffff')
}

export function setTheme(setting: ThemeSetting) {
  theme.setting = setting
  try {
    localStorage.setItem(KEY, setting)
  } catch {
    // Not saved; the choice still applies for this visit.
  }
  apply()
}

media.addEventListener('change', apply)
apply()
