import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { getHandoffTargets, HANDOFF_TARGETS } from '../shared/handoffRegistry'
import { useStudioTransfer } from '../shared/transferStore'
import { APP_VERSION } from '../version'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

function walkFiles(dir: string, exts: Set<string>): string[] {
  const out: string[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue
      out.push(...walkFiles(full, exts))
    } else if (exts.has(path.extname(entry.name).toLowerCase())) {
      out.push(full)
    }
  }
  return out
}

describe('版本规范、零水印、架构隔离与内核完整性守卫', () => {
  it('版本号严格遵循两段式 vX.Y（逢 10 进 1，禁止三段式）', () => {
    expect(APP_VERSION).toMatch(/^v\d+\.\d$/)
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    expect(pkg.appVersion).toBe(APP_VERSION)
    expect(pkg.version).toBeUndefined()

    const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8')
    const headings = [...changelog.matchAll(/^#{2,3}\s+v?(\d+\.\d+(?:\.\d+)*)/gm)].map((m) => m[1])
    expect(headings.length).toBeGreaterThan(0)
    expect(`v${headings[0]}`).toBe(APP_VERSION)
    for (const h of headings) {
      expect(h).toMatch(/^\d+\.\d$/)
    }
  })

  it('项目界面、代码、注释与文档均不包含 AI 生成水印或代理署名', () => {
    const forbidden = [
      /由\s*AI\s*生成/i,
      /AI\s*generated/i,
      /Generated\s+by\s+AI/i,
      /Antigravity/i,
      /Co-authored-by/i,
      /\bClaude\b/i,
      /\bGemini\b/i,
      /\bChatGPT\b/i,
    ]
    const targets = [
      path.join(root, 'index.html'),
      path.join(root, 'README.md'),
      path.join(root, 'CHANGELOG.md'),
      ...walkFiles(path.join(root, 'src'), new Set(['.ts', '.tsx', '.js', '.css'])).filter(
        (fp) => !fp.endsWith('hygiene.spec.ts'),
      ),
    ]
    const hits: string[] = []
    for (const fp of targets) {
      if (!fs.existsSync(fp)) continue
      const content = fs.readFileSync(fp, 'utf8')
      for (const re of forbidden) {
        if (re.test(content)) {
          hits.push(`${path.relative(root, fp)} matched ${re}`)
        }
      }
    }
    expect(hits).toEqual([])
  })

  it('已彻底移除 @imgly 与重复 onnxruntime-web 依赖，统一共享 R2 ORT 1.22 并保有同源 FFmpeg 资产', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'))
    expect(pkg.dependencies?.['@imgly/background-removal']).toBeUndefined()
    expect(pkg.dependencies?.['onnxruntime-web']).toBeUndefined()
    expect(fs.existsSync(path.join(root, 'public/ort'))).toBe(false)
    expect(fs.existsSync(path.join(root, 'public/ffmpeg-core/ffmpeg-core.js'))).toBe(true)
    expect(fs.existsSync(path.join(root, 'public/ffmpeg-core-mt/ffmpeg-core.js'))).toBe(true)
    expect(fs.existsSync(path.join(root, 'public/ffmpeg-core-mt/ffmpeg-core.worker.js'))).toBe(true)
    const lamaSrc = fs.readFileSync(path.join(root, 'src/engines/eraser/core/lama.ts'), 'utf8')
    expect(lamaSrc).toContain('AI_ORT_WASM_URL')
    expect(lamaSrc).not.toContain('onnxruntime-web/wasm')
  })

  it('KOKA-SVG 核心纯算力引擎与全部 vendor WASM 完整存在', () => {
    const coreFiles = [
      'precision-engine.js',
      'precision-worker.js',
      'icon-studio.js',
      'matte.js',
      'merge-paths.js',
      'preprocess.js',
      'denoise.js',
      'svg-enhance.js',
      'svg-compat.js',
      'refine.js',
    ]
    for (const f of coreFiles) {
      expect(fs.existsSync(path.join(root, 'src/engines/vector/core', f))).toBe(true)
    }
    const vendorFiles = [
      'resvg.mjs',
      'resvg_bg.wasm',
      'vtracer.js',
      'vtracer_wasm_bg.wasm',
      'potrace.js',
      'svgo.js',
      'paper-full.min.js',
      'imagetracer.js',
    ]
    for (const f of vendorFiles) {
      expect(fs.existsSync(path.join(root, 'public/vendor', f))).toBe(true)
    }
  })

  it('架构隔离门禁：各工坊 src/workspaces/<A> 严禁直接导入其他工坊 src/workspaces/<B>', () => {
    const wsRoot = path.join(root, 'src/workspaces')
    const wsDirs = fs
      .readdirSync(wsRoot, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)

    const violations: string[] = []
    const importRe = /(?:from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\))/g

    for (const wsName of wsDirs) {
      const myDir = path.join(wsRoot, wsName)
      for (const fp of walkFiles(myDir, new Set(['.ts', '.tsx', '.js', '.jsx']))) {
        const content = fs.readFileSync(fp, 'utf8')
        for (const m of content.matchAll(importRe)) {
          const spec = m[1] || m[2]
          if (!spec || !spec.startsWith('.')) continue
          const resolved = path.resolve(path.dirname(fp), spec)
          const relToWs = path.relative(wsRoot, resolved)
          if (relToWs.startsWith('..') || path.isAbsolute(relToWs)) continue
          const targetWs = relToWs.split(path.sep)[0]
          if (targetWs && targetWs !== wsName && wsDirs.includes(targetWs)) {
            violations.push(`${path.relative(root, fp)} -> ${spec} (跨工坊直连 ${wsName} -> ${targetWs})`)
          }
        }
      }
    }
    expect(violations).toEqual([])
  })

  it('架构分层门禁：shared / design-system / engines 严禁反向导入 workspaces', () => {
    const wsRoot = path.join(root, 'src/workspaces')
    const layers = ['src/shared', 'src/design-system', 'src/engines']
    const importRe = /(?:from\s+['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\))/g
    const violations: string[] = []

    for (const layer of layers) {
      const layerDir = path.join(root, layer)
      if (!fs.existsSync(layerDir)) continue
      for (const fp of walkFiles(layerDir, new Set(['.ts', '.tsx', '.js', '.jsx']))) {
        const content = fs.readFileSync(fp, 'utf8')
        for (const m of content.matchAll(importRe)) {
          const spec = m[1] || m[2]
          if (!spec || !spec.startsWith('.')) continue
          const resolved = path.resolve(path.dirname(fp), spec)
          const rel = path.relative(wsRoot, resolved)
          if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
            violations.push(`${path.relative(root, fp)} -> ${spec}`)
          }
        }
      }
    }
    expect(violations).toEqual([])
  })

  it('隐私与托管配置守卫：界面源码不暴露个人邮箱、_headers 含强缓存、FFmpeg 优先自建 R2', () => {
    const uiFiles = [
      path.join(root, 'index.html'),
      path.join(root, 'src/version.ts'),
      ...walkFiles(path.join(root, 'src/design-system'), new Set(['.ts', '.tsx'])),
      ...walkFiles(path.join(root, 'src/workspaces'), new Set(['.ts', '.tsx'])),
    ]
    const emailRe = /koka2996978242@outlook\.com/i
    const leaks = uiFiles
      .filter((fp) => fs.existsSync(fp) && emailRe.test(fs.readFileSync(fp, 'utf8')))
      .map((fp) => path.relative(root, fp))
    expect(leaks).toEqual([])

    const headers = fs.readFileSync(path.join(root, 'public/_headers'), 'utf8')
    expect(headers).toContain('Cross-Origin-Opener-Policy: same-origin')
    expect(headers).toContain('Cross-Origin-Embedder-Policy: credentialless')
    expect(headers).toContain('/assets/*')
    expect(headers).toContain('max-age=31536000, immutable')

    const ffmpegSrc = fs.readFileSync(path.join(root, 'src/engines/video/lib/ffmpegEngine.ts'), 'utf8')
    expect(ffmpegSrc).toContain('pub-fd9dfde9afe14a91be8d1ec991954f07.r2.dev/ffmpeg')
  })

  it('跨工坊内存零拷贝流转注册表与传输总线工作正常', () => {
    const ids = HANDOFF_TARGETS.map((t) => t.target)
    expect(new Set(ids).size).toBe(ids.length)

    const rasterFromPhoto = getHandoffTargets({ kind: 'raster', exclude: 'photo' })
    expect(rasterFromPhoto.some((t) => t.target === 'photo')).toBe(false)
    expect(rasterFromPhoto.some((t) => t.target === 'eraser')).toBe(true)
    expect(rasterFromPhoto.some((t) => t.target === 'collage')).toBe(true)
    expect(rasterFromPhoto.some((t) => t.target === 'vector-r2v')).toBe(true)
    expect(rasterFromPhoto.some((t) => t.target === 'vector-icon')).toBe(true)

    const f1 = new File([new Uint8Array([1, 2, 3])], 'sample-1.png', { type: 'image/png' })
    const f2 = new File([new Uint8Array([4, 5, 6])], 'sample-2.png', { type: 'image/png' })
    useStudioTransfer.getState().sendFiles('collage', [f1, f2], '测试来源')
    const hit = useStudioTransfer.getState().consume('collage')
    expect(hit?.files).toHaveLength(2)
    expect(hit?.sourceLabel).toBe('测试来源')
    expect(useStudioTransfer.getState().consume('collage')).toBeNull()
  })
})
