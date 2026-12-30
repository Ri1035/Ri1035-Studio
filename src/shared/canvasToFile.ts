/** 将 Data URL 转为浏览器原生 File，用于跨工坊内存零拷贝流转 */
export function dataUrlToFile(dataUrl: string, fileName: string): File {
  const comma = dataUrl.indexOf(',')
  const header = comma >= 0 ? dataUrl.slice(0, comma) : ''
  const payload = comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl
  const mimeMatch = /data:([^;]+)/i.exec(header)
  const mime = mimeMatch ? mimeMatch[1] : 'image/png'

  if (/;base64/i.test(header)) {
    const binary = atob(payload)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return new File([bytes], fileName, { type: mime })
  }

  return new File([decodeURIComponent(payload)], fileName, { type: mime })
}

/** 将纯 SVG 源码封装为 File，可直接发往矢量/图标/图片/拼图等工坊 */
export function svgTextToFile(svg: string, fileName: string): File {
  return new File([svg], fileName, { type: 'image/svg+xml' })
}
