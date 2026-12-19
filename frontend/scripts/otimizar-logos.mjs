// Recria somente as variantes de exibição; preserva os PNGs originais da marca.
// Requer as dependências já instaladas do backend (Sharp); não instala nem baixa nada.
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const require = createRequire(new URL('../../backend/package.json', import.meta.url))
const sharp = require('sharp')
const assets = fileURLToPath(new URL('../src/assets/', import.meta.url))

for (const tema of ['claro', 'escuro']) {
  for (const altura of [96, 192]) {
    const destino = join(assets, `logo-${tema}-${altura}.webp`)
    const resultado = await sharp(join(assets, `logo-${tema}.png`))
      .resize({ height: altura, withoutEnlargement: true })
      .webp({ lossless: true, effort: 6 })
      .toFile(destino)
    console.log(`logo-${tema}-${altura}.webp: ${resultado.width} × ${resultado.height}, ${resultado.size} bytes`)
  }
}
