// Sahnelerin kullandığı yazı tiplerini sabit adlarla public/fonts altına koyar.
import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'

const out = new URL('../public/fonts/', import.meta.url)
mkdirSync(out, { recursive: true })
const RANGE = {
  'latin-ext': 'U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF',
  latin: 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD',
}
const FONTS = [
  ['Archivo Variable', '@fontsource-variable/archivo', 'archivo', 'wdth-normal', 'font-weight:100 900;font-stretch:62% 125%'],
  ['Archivo Black', '@fontsource/archivo-black', 'archivo-black', '400-normal', 'font-weight:400'],
  ['Bebas Neue', '@fontsource/bebas-neue', 'bebas-neue', '400-normal', 'font-weight:400'],
  ['DM Serif Display', '@fontsource/dm-serif-display', 'dm-serif-display', '400-normal', 'font-weight:400'],
  ['Caveat', '@fontsource/caveat', 'caveat', '400-normal', 'font-weight:400'],
]
let css = ''
for (const [family, pkg, file, kind, extra] of FONTS) {
  for (const [subset, range] of Object.entries(RANGE)) {
    const name = `${file}-${subset}-${kind}.woff2`
    copyFileSync(new URL(`../node_modules/${pkg}/files/${name}`, import.meta.url), new URL(name, out))
    css += `@font-face{font-family:'${family}';src:url(${name}) format('woff2');${extra};unicode-range:${range}}\n`
  }
}
writeFileSync(new URL('fonts.css', out), css)
