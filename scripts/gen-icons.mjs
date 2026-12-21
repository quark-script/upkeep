import { Resvg } from '@resvg/resvg-js'
import { writeFileSync } from 'fs'

// "UK" in JetBrains Mono Bold, as outlines. Drawn as text it came out in another
// font wherever that one isn't installed.
const UK = 'M40.4 62Q36.97 62 35.04 60.13Q33.12 58.25 33.12 55.02V38.32H37.12V55Q37.12 56.66 37.95 57.58Q38.78 58.5 40.4 58.5Q41.98 58.5 42.83 57.58Q43.68 56.66 43.68 55V38.32H47.68V55.02Q47.68 58.25 45.76 60.12Q43.85 62 40.4 62Z'
  + 'M52.44 61.68V38.32H56.44V47.77H59.21L63.6 38.32H67.96L62.74 49.51L68.2 61.68H63.74L59.17 51.41H56.44V61.68Z'

/** The icon on a 100 by 100 square, its corners rounded by `radius`. */
const icon = radius => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <radialGradient id="glow" cx="35%" cy="20%" r="65%">
    <stop offset="0" stop-color="#B0413E" stop-opacity="0.35"/>
    <stop offset="1" stop-color="#B0413E" stop-opacity="0"/>
  </radialGradient>
  <rect width="100" height="100" rx="${radius}" fill="#0E0E10"/>
  <rect width="100" height="100" rx="${radius}" fill="url(#glow)"/>
  <rect x="22" y="22" width="56" height="56" rx="10" fill="#B0413E"/>
  <path d="${UK}" fill="#EDEAE3"/>
</svg>
`

const save = (name, content) => {
  writeFileSync(new URL(`../public/${name}`, import.meta.url), content)
  console.log(`✓ ${name}`)
}
const png = (radius, size) => new Resvg(icon(radius), { fitTo: { mode: 'width', value: size } }).render().asPng()

save('favicon.svg', icon(22))
save('pwa-192x192.png', png(22, 192))
save('pwa-512x512.png', png(22, 512))
// Phones cut these two to their own shape, so they fill the whole square.
save('pwa-maskable-512x512.png', png(0, 512))
save('apple-touch-icon.png', png(0, 180))
