import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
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

describe('版本规范、零水印与内核完整性守卫', () => {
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
      ...walkFiles(path.join(root, 'src'), new Set(['.ts', '.tsx', '.css'])).filter(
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

  it('KOKA-SVG 核心纯算力引擎与全部 vendor WASM 完整存在', () => {
    const coreFiles = [
      'precision-engine.js',
      'precision-worker.js',
      'icon-studio.js',
      'matte.js',
      'merge-paths.js',
      'preprocess.js',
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
})
