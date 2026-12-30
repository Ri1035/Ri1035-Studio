import { execFileSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const verifyDir = path.join(root, 'scripts', 'verify')
const scripts = [
  'verify-perceptual.mjs',
  'verify-icon-studio.mjs',
  'verify-precision.mjs',
  'verify-ai-matte.mjs',
  'verify-ai-upscale.mjs',
]

for (const name of scripts) {
  console.log(`\n=== Running ${name} ===`)
  execFileSync(process.execPath, [path.join(verifyDir, name)], {
    cwd: root,
    stdio: 'inherit',
  })
}
console.log('\nAll 5 vector/AI core verification scripts passed.')
