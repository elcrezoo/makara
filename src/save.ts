import { usePrefs } from './prefs'

type SaveHook = (blob: Blob, name: string) => Promise<void>

/** Dosyayı kaydeder. Masaüstünde dosyanın yolunu döndürür. Başka bir kabuk `makaraSave` ile devralabilir. */
export async function saveBlob(blob: Blob, name: string): Promise<string | null> {
  if (window.desktop) {
    const { folder } = usePrefs.getState()
    const data = await blob.arrayBuffer()
    return folder ? window.desktop.saveTo(data, folder, name) : window.desktop.save(data, name)
  }
  const hook = (globalThis as { makaraSave?: SaveHook }).makaraSave
  if (hook) {
    await hook(blob, name)
    return null
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return null
}
