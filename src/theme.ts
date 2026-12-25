export type Theme = 'light' | 'dark' | 'system'
const KEY = 'tema'
const dark = matchMedia('(prefers-color-scheme: dark)')

export function theme(): Theme {
  try {
    return (localStorage.getItem(KEY) as Theme) ?? 'light'
  } catch {
    return 'light'
  }
}
export function applyTheme(t = theme()) {
  const on = t === 'dark' || (t === 'system' && dark.matches)
  document.documentElement.dataset.theme = on ? 'dark' : 'light'
  void window.desktop?.setTheme(on)
}
export function setTheme(t: Theme) {
  try { localStorage.setItem(KEY, t) } catch { /* depolama kapalıysa yalnızca bu oturumda geçerli */ }
  applyTheme(t)
}
dark.addEventListener('change', () => applyTheme())
