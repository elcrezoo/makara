type SaveHook = (blob: Blob, name: string) => Promise<void>

/** Dosyayı kaydeder. Kullanıcı vazgeçtiyse false döner. Başka bir kabuk `heimerSave` ile devralabilir. */
export async function saveBlob(blob: Blob, name: string): Promise<boolean> {
  if (window.desktop) return !!(await window.desktop.save(await blob.arrayBuffer(), name))
  const hook = (globalThis as { heimerSave?: SaveHook }).heimerSave
  if (hook) {
    await hook(blob, name)
    return true
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000)
  return true
}
