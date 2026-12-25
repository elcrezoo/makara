import qrcode from 'qrcode-generator'

/** Bağlantı veya metinden, kenar boşluğuyla birlikte QR kod çizer. */
export async function qrFile(text: string, color = '#000000'): Promise<Blob> {
  const qr = qrcode(0, 'M')
  // Kod baytlarla yazılır; Türkçe harfler için UTF-8'e çevrilir.
  qr.addData(String.fromCharCode(...new TextEncoder().encode(text)))
  qr.make()
  const n = qr.getModuleCount()
  const cell = Math.ceil(800 / (n + 8))
  const c = new OffscreenCanvas(cell * (n + 8), cell * (n + 8))
  const x = c.getContext('2d')!
  x.fillStyle = '#ffffff'
  x.fillRect(0, 0, c.width, c.height)
  x.fillStyle = color
  for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) if (qr.isDark(i, k)) x.fillRect((k + 4) * cell, (i + 4) * cell, cell, cell)
  return c.convertToBlob({ type: 'image/png' })
}
