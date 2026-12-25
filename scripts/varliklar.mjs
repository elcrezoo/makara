// Yazı tiplerini public/fonts altına, yapay zekâ çalışma dosyalarını public/ort altına koyar.
import { copyFileSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const out = new URL('../public/fonts/', import.meta.url)
mkdirSync(out, { recursive: true })
const RANGE = {
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
}
const one = (family, file, weight = 400) => [family, `@fontsource/${file}`, file, `${weight}-normal`, `font-weight:${weight}`]
const FONTS = [
  ['Archivo Variable', '@fontsource-variable/archivo', 'archivo', 'wdth-normal', 'font-weight:100 900;font-stretch:62% 125%'],
  one('Archivo Black', 'archivo-black'), one('Bebas Neue', 'bebas-neue'), one('DM Serif Display', 'dm-serif-display'), one('Caveat', 'caveat'), one('Caveat', 'caveat', 600),
  one('Anton', 'anton'), one('Poppins', 'poppins', 700), one('Playfair Display', 'playfair-display', 700), one('Abril Fatface', 'abril-fatface'), one('Pacifico', 'pacifico'),
  one('Lobster', 'lobster'), one('Dancing Script', 'dancing-script', 700), one('Bangers', 'bangers'), one('Titan One', 'titan-one'), one('Righteous', 'righteous'),
  one('Russo One', 'russo-one'), one('Press Start 2P', 'press-start-2p'), one('Monoton', 'monoton'),
]
let css = ''
for (const [family, pkg, file, kind, extra] of FONTS) {
  for (const [subset, range] of Object.entries(RANGE)) {
    const name = `${file}-${subset}-${kind}.woff2`
    copyFileSync(new URL(`../node_modules/${pkg}/files/${name}`, import.meta.url), new URL(name, out))
    css += `@font-face{font-family:'${family}';src:url(${name}) format('woff2');${extra};unicode-range:${range};font-display:swap}\n`
  }
}
writeFileSync(new URL('fonts.css', out), css)

const near = createRequire(createRequire(import.meta.url).resolve('@huggingface/transformers'))
const ort = dirname(near.resolve('onnxruntime-web'))
const to = new URL('../public/ort/', import.meta.url)
mkdirSync(to, { recursive: true })
for (const f of readdirSync(ort)) if (/^ort-wasm-simd-threaded\.(asyncify\.)?(mjs|wasm)$/.test(f)) copyFileSync(join(ort, f), new URL(f, to))
