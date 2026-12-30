import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { initWasm, Resvg } from '../public/vendor/resvg.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const logoPath = path.join(root, 'public', 'logo.svg')
const rawSvg = fs.readFileSync(logoPath, 'utf8')

const vbMatch = rawSvg.match(/viewBox=["']\s*([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)\s*["']/i)
const RAW_W = vbMatch ? Number(vbMatch[3]) : 503.63
const RAW_H = vbMatch ? Number(vbMatch[4]) : 577.35
const inner = rawSvg.replace(/^[\s\S]*?<svg[^>]*>/i, '').replace(/<\/svg>[\s\S]*$/i, '')

function buildSvg(size, opts) {
  const pad = size * opts.pad
  const box = size - pad * 2
  const scale = Math.min(box / RAW_W, box / RAW_H)
  const w = RAW_W * scale
  const h = RAW_H * scale
  const x = (size - w) / 2
  const y = (size - h) / 2
  const bg = opts.bg
    ? `<rect width="${size}" height="${size}" rx="${(size * opts.radius).toFixed(2)}" fill="${opts.bg}"/>`
    : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">${bg}<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${scale.toFixed(6)})">${inner}</g></svg>`
}

function buildIco(entries) {
  const count = entries.length
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(count, 4)
  const dir = Buffer.alloc(16 * count)
  let offset = 6 + 16 * count
  const parts = [header, dir]
  entries.forEach((e, i) => {
    const o = i * 16
    dir.writeUInt8(e.size >= 256 ? 0 : e.size, o)
    dir.writeUInt8(e.size >= 256 ? 0 : e.size, o + 1)
    dir.writeUInt8(0, o + 2)
    dir.writeUInt8(0, o + 3)
    dir.writeUInt16LE(1, o + 4)
    dir.writeUInt16LE(32, o + 6)
    dir.writeUInt32LE(e.png.length, o + 8)
    dir.writeUInt32LE(offset, o + 12)
    offset += e.png.length
    parts.push(e.png)
  })
  return Buffer.concat(parts)
}

const LIGHT_OPTS = { bg: '#FFFFFF', pad: 0.1, radius: 0.22 }

;(async () => {
  const wasmBuf = fs.readFileSync(path.join(root, 'public', 'vendor', 'resvg_bg.wasm'))
  await initWasm(new Response(wasmBuf, { headers: { 'Content-Type': 'application/wasm' } }))

  const outDir = path.join(root, 'public')
  const render = (svg, size) => {
    const r = new Resvg(svg, {
      fitTo: { mode: 'width', value: size },
      font: { loadSystemFonts: true, defaultFontFamily: 'Arial' },
    })
    return Buffer.from(r.render().asPng())
  }

  for (const size of [16, 32, 48, 64, 180, 192, 512]) {
    const png = render(buildSvg(size, LIGHT_OPTS), size)
    fs.writeFileSync(path.join(outDir, `icon-light-${size}.png`), png)
  }

  const icoEntries = [16, 32, 48].map((size) => ({
    size,
    png: render(buildSvg(size, LIGHT_OPTS), size),
  }))
  fs.writeFileSync(path.join(outDir, 'favicon.ico'), buildIco(icoEntries))
  fs.writeFileSync(path.join(outDir, 'favicon.svg'), buildSvg(64, LIGHT_OPTS))
  fs.copyFileSync(path.join(outDir, 'icon-light-180.png'), path.join(outDir, 'apple-touch-icon.png'))
  console.log('Generated favicon & app icon suite from public/logo.svg')
})()
