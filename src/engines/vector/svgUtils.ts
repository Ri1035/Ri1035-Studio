export const MAX_SIDE = 2400

export const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0))

export function fmtBytes(n: number): string {
  if (n < 1024) return `${n} B`
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`
  return `${(n / 1024 / 1024).toFixed(2)} MB`
}

export function stripExt(name: string): string {
  return name.replace(/\.[^.]+$/, '')
}

export function hasDrawable(text: string): boolean {
  return /<(path|rect|circle|ellipse|line|polyline|polygon|text|image|use)\b/i.test(text)
}

export function downloadBlob(blob: Blob, name: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export function revokeUrl(u: string): void {
  if (u && u.startsWith('blob:')) URL.revokeObjectURL(u)
}

export function hexToRgb(hex: string): [number, number, number] {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim())
  if (!m) return [255, 255, 255]
  const n = parseInt(m[1], 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

export function rgbToHex([r, g, b]: [number, number, number] | number[]): string {
  return (
    '#' +
    [r, g, b]
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0'))
      .join('')
  )
}

export function imageDataToCanvas(imageData: ImageData): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = imageData.width
  c.height = imageData.height
  c.getContext('2d')!.putImageData(imageData, 0, 0)
  return c
}

function dataUrlToBlob(dataUrl: string): Blob {
  const head = dataUrl.slice(0, dataUrl.indexOf(','))
  const mime = (head.match(/:(.*?);/) || [])[1] || 'application/octet-stream'
  const bin = atob(dataUrl.slice(dataUrl.indexOf(',') + 1))
  const u8 = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i)
  return new Blob([u8], { type: mime })
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format = 'image/png',
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    let settled = false
    const fallback = () => {
      if (settled) return
      settled = true
      try {
        resolve(dataUrlToBlob(canvas.toDataURL(format, quality)))
      } catch {
        resolve(null)
      }
    }
    const timer = setTimeout(fallback, 1500)
    try {
      canvas.toBlob(
        (b) => {
          if (settled) return
          if (b) {
            settled = true
            clearTimeout(timer)
            resolve(b)
          } else {
            clearTimeout(timer)
            fallback()
          }
        },
        format,
        quality,
      )
    } catch {
      clearTimeout(timer)
      fallback()
    }
  })
}

const fmtSupportCache: Record<string, boolean> = {}
export function supportsFormat(mime: string): boolean {
  if (mime in fmtSupportCache) return fmtSupportCache[mime]
  let ok = false
  try {
    const c = document.createElement('canvas')
    c.width = 1
    c.height = 1
    ok = c.toDataURL(mime).startsWith(`data:${mime}`)
  } catch {
    ok = false
  }
  fmtSupportCache[mime] = ok
  return ok
}

export async function loadRasterFile(
  file: Blob,
): Promise<{ imageData: ImageData; w: number; h: number }> {
  if (file.type && !file.type.startsWith('image/')) {
    throw new Error('请选择图片文件')
  }
  const bmp = await createImageBitmap(file)
  try {
    const scale = Math.min(1, MAX_SIDE / Math.max(bmp.width, bmp.height))
    const w = Math.max(1, Math.round(bmp.width * scale))
    const h = Math.max(1, Math.round(bmp.height * scale))
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(bmp, 0, 0, w, h)
    return { imageData: ctx.getImageData(0, 0, w, h), w, h }
  } finally {
    bmp.close?.()
  }
}

export function resizeImageDataMaxSide(imgData: ImageData, maxSide: number): ImageData {
  const { width: w, height: h } = imgData
  if (!maxSide || Math.max(w, h) <= maxSide) return imgData
  const scale = maxSide / Math.max(w, h)
  const nw = Math.max(1, Math.round(w * scale))
  const nh = Math.max(1, Math.round(h * scale))
  const srcC = imageDataToCanvas(imgData)
  const dstC = document.createElement('canvas')
  dstC.width = nw
  dstC.height = nh
  const ctx = dstC.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(srcC, 0, 0, nw, nh)
  return ctx.getImageData(0, 0, nw, nh)
}

export function loadImageEl(url: string, timeout = 12_000): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const timer = setTimeout(() => reject(new Error('图像解码超时')), timeout)
    img.onload = () => {
      clearTimeout(timer)
      resolve(img)
    }
    img.onerror = () => {
      clearTimeout(timer)
      reject(new Error('图像解码失败'))
    }
    img.src = url
  })
}

export async function rasterizeViaCanvas(
  svgUrl: string,
  w: number,
  h: number,
  bg: string,
  format: string,
): Promise<HTMLCanvasElement> {
  const img = await loadImageEl(svgUrl)
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  if (bg && bg !== 'transparent') {
    ctx.fillStyle = bg
    ctx.fillRect(0, 0, w, h)
  } else if (format === 'image/jpeg') {
    ctx.fillStyle = '#FFFFFF'
    ctx.fillRect(0, 0, w, h)
  }
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, 0, 0, w, h)
  return c
}

export function downsampleCanvas(
  srcCanvas: HTMLCanvasElement,
  w: number,
  h: number,
): HTMLCanvasElement {
  if (srcCanvas.width === w && srcCanvas.height === h) return srcCanvas
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(srcCanvas, 0, 0, w, h)
  return c
}

export function ensureSvgSize(
  svgText: string,
  w: number,
  h: number,
  force = false,
  viewW = w,
  viewH = h,
): string {
  try {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
    if (doc.querySelector('parsererror')) return svgText
    const el = doc.documentElement
    if (!el.getAttribute('xmlns')) el.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    if (!el.getAttribute('viewBox')) el.setAttribute('viewBox', `0 0 ${viewW} ${viewH}`)
    if (force || !el.getAttribute('width')) el.setAttribute('width', String(w))
    if (force || !el.getAttribute('height')) el.setAttribute('height', String(h))
    return new XMLSerializer().serializeToString(el)
  } catch {
    return svgText
  }
}

export function parseSvgMeta(text: string): { w: number; h: number } {
  let w = 0
  let h = 0
  try {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml')
    const el = doc.documentElement
    const vb = (el.getAttribute('viewBox') || '')
      .trim()
      .split(/[\s,]+/)
      .map(Number)
    if (vb.length === 4 && vb[2] > 0 && vb[3] > 0) {
      w = vb[2]
      h = vb[3]
    }
    if (!w) {
      w = parseFloat(el.getAttribute('width') || '') || 300
      h = parseFloat(el.getAttribute('height') || '') || 150
    }
  } catch {
    w = 300
    h = 150
  }
  return { w: Math.max(1, Math.round(w)), h: Math.max(1, Math.round(h)) }
}

export async function readSvgFile(file: Blob): Promise<string> {
  const buf = await file.arrayBuffer()
  const u8 = new Uint8Array(buf)
  if (u8[0] === 0x1f && u8[1] === 0x8b) {
    const stream = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))
    return await new Response(stream).text()
  }
  return new TextDecoder('utf-8').decode(buf)
}

export async function gzipBlob(text: string): Promise<Blob> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Blob([await new Response(stream).arrayBuffer()], { type: 'image/svg+xml' })
}

export function localOptimizeSvg(
  src: string,
  opt: { meta: boolean; empty: boolean; precision: number },
): string {
  let s = src
  s = s.replace(/<!--[\s\S]*?-->/g, '')
  s = s.replace(/<\?xml[\s\S]*?\?>/gi, '')
  s = s.replace(/<!DOCTYPE[\s\S]*?>/gi, '')
  if (opt.meta) {
    s = s.replace(/<(metadata|title|desc)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    s = s.replace(/<(metadata|title|desc)\b[^>]*\/>/gi, '')
    s = s.replace(/\s(?:xmlns:xlink|xmlns:dc|xmlns:cc|xmlns:rdf)="[^"]*"/g, '')
  }
  if (opt.empty) {
    let prev: string
    do {
      prev = s
      s = s.replace(/<g\b[^>]*>\s*<\/g>/gi, '')
      s = s.replace(/<defs\b[^>]*>\s*<\/defs>/gi, '')
    } while (s !== prev)
  }
  if (opt.precision < 6) {
    const p = opt.precision
    s = s.replace(/-?\d+\.\d+/g, (m) => {
      const fixed = parseFloat(m).toFixed(p).replace(/\.?0+$/, '')
      return fixed === '' || fixed === '-' ? '0' : fixed
    })
  }
  return s.replace(/>\s+</g, '><').replace(/\s{2,}/g, ' ').trim()
}

export function applySvgColorRemap(svgText: string, remap: Record<string, string>): string {
  const entries = Object.entries(remap || {})
  if (!entries.length) return svgText
  let out = svgText
  for (const [fromHex, toHex] of entries) {
    if (!fromHex || !toHex || fromHex.toLowerCase() === toHex.toLowerCase()) continue
    const fLow = fromHex.toLowerCase()
    const tLow = toHex.toLowerCase()
    const variants = [fLow]
    if (
      /^#[0-9a-f]{6}$/.test(fLow) &&
      fLow[1] === fLow[2] &&
      fLow[3] === fLow[4] &&
      fLow[5] === fLow[6]
    ) {
      variants.push('#' + fLow[1] + fLow[3] + fLow[5])
    }
    for (const v of variants) {
      const esc = v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`(fill|stroke|stop-color)=["']${esc}["']`, 'gi')
      out = out.replace(re, `$1="${tLow}"`)
    }
    const escFull = fLow.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const reG = new RegExp(`(<g\\b[^>]*\\bid=["'])${escFull}([0-9a-f]{2}["'])`, 'gi')
    out = out.replace(reG, `$1${tLow}$2`)
  }
  return out
}

function extractPathAnchors(d: string, out: [number, number][], cap = 6000): void {
  const re = /[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g
  const toks = d.match(re) || []
  let i = 0
  let cmd = ''
  let cx = 0
  let cy = 0
  let sx = 0
  let sy = 0
  const num = () => parseFloat(toks[i++])
  const hasNum = () => i < toks.length && !/^[A-Za-z]$/.test(toks[i])
  const push = (x: number, y: number) => {
    if (isFinite(x) && isFinite(y) && out.length < cap) out.push([x, y])
  }
  while (i < toks.length && out.length < cap) {
    if (/^[A-Za-z]$/.test(toks[i])) {
      cmd = toks[i++]
      if (cmd === 'Z' || cmd === 'z') {
        cx = sx
        cy = sy
        continue
      }
    }
    if (!cmd) {
      i++
      continue
    }
    const rel = cmd === cmd.toLowerCase()
    const C = cmd.toUpperCase()
    if (C === 'M') {
      let x = num()
      let y = num()
      if (rel) {
        x += cx
        y += cy
      }
      cx = sx = x
      cy = sy = y
      push(cx, cy)
      while (hasNum()) {
        let lx = num()
        let ly = num()
        if (rel) {
          lx += cx
          ly += cy
        }
        cx = lx
        cy = ly
        push(cx, cy)
      }
      cmd = rel ? 'l' : 'L'
    } else if (C === 'L') {
      while (hasNum()) {
        let x = num()
        let y = num()
        if (rel) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        push(cx, cy)
      }
    } else if (C === 'H') {
      while (hasNum()) {
        const x = num()
        cx = rel ? cx + x : x
        push(cx, cy)
      }
    } else if (C === 'V') {
      while (hasNum()) {
        const y = num()
        cy = rel ? cy + y : y
        push(cx, cy)
      }
    } else if (C === 'C') {
      while (hasNum()) {
        num()
        num()
        num()
        num()
        let x = num()
        let y = num()
        if (rel) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        push(cx, cy)
      }
    } else if (C === 'S' || C === 'Q') {
      while (hasNum()) {
        num()
        num()
        let x = num()
        let y = num()
        if (rel) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        push(cx, cy)
      }
    } else if (C === 'T') {
      while (hasNum()) {
        let x = num()
        let y = num()
        if (rel) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        push(cx, cy)
      }
    } else if (C === 'A') {
      while (hasNum()) {
        num()
        num()
        num()
        num()
        num()
        let x = num()
        let y = num()
        if (rel) {
          x += cx
          y += cy
        }
        cx = x
        cy = y
        push(cx, cy)
      }
    } else {
      i++
    }
  }
}

export function buildWireframeSvg(svgText: string, fallbackW = 0, fallbackH = 0): string {
  try {
    const doc = new DOMParser().parseFromString(svgText, 'image/svg+xml')
    if (doc.querySelector('parsererror')) return svgText
    doc.querySelectorAll('script').forEach((el) => el.remove())
    const root = doc.documentElement
    if (!root.getAttribute('xmlns')) root.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    if (!root.getAttribute('viewBox') && fallbackW && fallbackH) {
      root.setAttribute('viewBox', `0 0 ${fallbackW} ${fallbackH}`)
    }
    const anchors: [number, number][] = []
    doc.querySelectorAll('path,rect,circle,ellipse,polygon,polyline,line').forEach((el) => {
      if (el.closest('defs, clipPath, mask')) return
      el.setAttribute('fill', 'rgba(229, 122, 0, 0.06)')
      el.setAttribute('stroke', '#E57A00')
      el.setAttribute('stroke-width', '1.15')
      el.setAttribute('vector-effect', 'non-scaling-stroke')
      el.setAttribute('stroke-linejoin', 'round')
      if (el.tagName.toLowerCase() === 'path') {
        extractPathAnchors(el.getAttribute('d') || '', anchors, 6000)
      }
    })
    if (anchors.length) {
      const dotPath = doc.createElementNS('http://www.w3.org/2000/svg', 'path')
      const cmds = anchors
        .map(([x, y]) => `M${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}h0.001`)
        .join('')
      dotPath.setAttribute('d', cmds)
      dotPath.setAttribute('fill', 'none')
      dotPath.setAttribute('stroke', '#0071E3')
      dotPath.setAttribute('stroke-width', '4.2')
      dotPath.setAttribute('stroke-linecap', 'round')
      dotPath.setAttribute('vector-effect', 'non-scaling-stroke')
      root.appendChild(dotPath)
    }
    return new XMLSerializer().serializeToString(root)
  } catch {
    return svgText
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

export function makeDemoCanvas(kind: 'color' | 'line'): HTMLCanvasElement {
  const S = 480
  const c = document.createElement('canvas')
  c.width = S
  c.height = S
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, S, S)

  if (kind === 'color') {
    ctx.fillStyle = '#F97316'
    ctx.beginPath()
    ctx.arc(170, 175, 100, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#2563EB'
    roundRect(ctx, 245, 205, 155, 150, 26)
    ctx.fill()
    ctx.fillStyle = '#111827'
    ctx.beginPath()
    ctx.moveTo(120, 400)
    ctx.lineTo(205, 265)
    ctx.lineTo(290, 400)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = '#10B981'
    ctx.lineWidth = 16
    ctx.beginPath()
    ctx.arc(330, 120, 58, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    ctx.strokeStyle = '#111111'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.lineWidth = 11
    ctx.beginPath()
    ctx.moveTo(50, 390)
    ctx.bezierCurveTo(120, 280, 150, 340, 215, 235)
    ctx.bezierCurveTo(275, 140, 330, 300, 425, 175)
    ctx.stroke()
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.arc(355, 108, 46, 0, Math.PI * 2)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(70, 425)
    ctx.lineTo(410, 425)
    ctx.stroke()
  }
  return c
}

export function makeIconDemoCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = 640
  c.height = 460
  const ctx = c.getContext('2d')!
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, 640, 460)

  const gx = 160
  const gy = 60
  const gs = 320
  const grad = ctx.createLinearGradient(gx, gy, gx + gs, gy + gs)
  grad.addColorStop(0, '#F59E0B')
  grad.addColorStop(1, '#EA580C')
  ctx.fillStyle = grad
  roundRect(ctx, gx, gy, gs, gs, 72)
  ctx.fill()

  ctx.fillStyle = 'rgba(255,255,255,0.22)'
  roundRect(ctx, gx + 24, gy + 20, gs - 48, 110, 48)
  ctx.fill()

  ctx.fillStyle = '#FFFFFF'
  const cx = gx + gs / 2
  const cy = gy + gs / 2
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? 88 : 34
    const a = (i * Math.PI) / 4 - Math.PI / 2
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
  return c
}
