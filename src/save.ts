type SaveHook = (blob: Blob, name: string) => Promise<void>

/** Dosyayı indirir. Uygulama başka bir kabuk içinde çalışıyorsa `heimerSave` ile devralınabilir. */
export async function saveBlob(blob: Blob, name: string) {
  const hook = (globalThis as { heimerSave?: SaveHook }).heimerSave
  if (hook) return hook(blob, name)
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
}
