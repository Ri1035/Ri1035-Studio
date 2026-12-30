import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

const BASE64URL_RE = /^[A-Za-z0-9_-]+$/

interface JwtParts {
  header: Record<string, unknown>
  payload: Record<string, unknown>
  signature: string
  isValid: boolean
  reason?: string
}

function decodeSegment(segment: string): string {
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/')
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4))
  const binary = atob(padded + pad)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

function parseJwt(token: string): JwtParts {
  const segments = token.trim().split('.')
  if (segments.length !== 3) {
    return { header: {}, payload: {}, signature: '', isValid: false, reason: 'JWT 必须由三段组成（header.payload.signature）' }
  }
  const [h, p, s] = segments
  if (!BASE64URL_RE.test(h) || !BASE64URL_RE.test(p) || !BASE64URL_RE.test(s)) {
    return { header: {}, payload: {}, signature: '', isValid: false, reason: 'JWT 段包含非法字符（应为 base64url）' }
  }
  try {
    return { header: JSON.parse(decodeSegment(h)), payload: JSON.parse(decodeSegment(p)), signature: s, isValid: true }
  } catch {
    return { header: {}, payload: {}, signature: '', isValid: false, reason: 'Header 或 Payload 不是合法 JSON' }
  }
}

function formatDate(value: unknown): string {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—'
  const d = new Date(value * 1000)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString('zh-CN', { hour12: false })
}

function relativeTime(value: unknown, nowMs: number): string {
  if (typeof value !== 'number') return ''
  const diff = value * 1000 - nowMs
  const abs = Math.abs(diff)
  const unit = abs < 60_000 ? '秒' : abs < 3_600_000 ? '分钟' : abs < 86_400_000 ? '小时' : '天'
  const n =
    unit === '秒' ? Math.round(abs / 1000) : unit === '分钟' ? Math.round(abs / 60_000) : unit === '小时' ? Math.round(abs / 3_600_000) : Math.round(abs / 86_400_000)
  return diff >= 0 ? `${n} ${unit}后` : `${n} ${unit}前`
}

const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJSaTEwMzUiLCJyb2xlIjoiY3JlYXRvciIsImlhdCI6MTczNTUyMDAwMCwiZXhwIjoxODkzNDQwMDAwfQ.demo_signature_only_local_decode'

export default function JwtTool() {
  const [token, setToken] = useState('')
  const [nowMs, setNowMs] = useState(() => Date.now())
  const parsed = useMemo(() => (token.trim() ? parseJwt(token) : null), [token])

  const rows = useMemo(() => {
    if (!parsed || !parsed.isValid) return []
    const exp = parsed.payload['exp']
    const iat = parsed.payload['iat']
    const nbf = parsed.payload['nbf']
    const result: [string, string][] = []
    if (iat !== undefined) result.push(['签发时间 (iat)', formatDate(iat) + ' · ' + relativeTime(iat, nowMs)])
    if (nbf !== undefined) result.push(['生效时间 (nbf)', formatDate(nbf) + ' · ' + relativeTime(nbf, nowMs)])
    if (exp !== undefined) {
      const expired = typeof exp === 'number' && exp * 1000 < nowMs
      result.push(['过期时间 (exp)', formatDate(exp) + ' · ' + relativeTime(exp, nowMs) + (expired ? ' · 已过期' : ' · 有效')])
    }
    return result
  }, [parsed, nowMs])

  return (
    <div className="grid flex-1 gap-5 lg:grid-cols-2">
      <div className="flex flex-col">
        <div className="mb-2 flex items-center justify-between gap-2">
          <label className="text-sm font-bold" htmlFor="jwt-input">
            输入 JWT（本地解码，不上传）
          </label>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNowMs(Date.now())
                setToken(SAMPLE_JWT)
              }}
              className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1 text-xs font-bold transition-colors hover:bg-[#177FD1]/5"
            >
              载入示例
            </button>
            {token && (
              <button
                type="button"
                onClick={() => setToken('')}
                className="rounded-xl border border-[var(--sk-border-strong)] bg-[var(--sk-surface)] px-3 py-1 text-xs font-bold text-[var(--sk-text-2)] transition-colors hover:bg-[#177FD1]/5"
              >
                清空
              </button>
            )}
          </div>
        </div>
        <textarea
          id="jwt-input"
          value={token}
          onChange={(e) => {
            setNowMs(Date.now())
            setToken(e.target.value)
          }}
          spellCheck={false}
          placeholder="粘贴 JWT，例如：eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NSJ9.signature"
          className="min-h-[clamp(280px,48vh,560px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-xs leading-relaxed outline-none focus:border-[#2192EB]"
        />
        <p className="mt-2 text-xs text-[var(--sk-text-3)]">
          说明：本工具仅在浏览器本地做解码展示与时间计算，不校验签名，密钥与令牌绝不出本机。
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {parsed && !parsed.isValid ? (
          <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-600">{parsed.reason}</div>
        ) : parsed?.isValid ? (
          <>
            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-bold">Header</span>
                <CopyButton text={JSON.stringify(parsed.header, null, 2)} />
              </div>
              <pre className="max-h-44 overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-black p-3 font-mono text-xs text-white">
                {JSON.stringify(parsed.header, null, 2)}
              </pre>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-sm font-bold">Payload</span>
                <CopyButton text={JSON.stringify(parsed.payload, null, 2)} />
              </div>
              <pre className="max-h-80 overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-black p-3 font-mono text-xs text-white">
                {JSON.stringify(parsed.payload, null, 2)}
              </pre>
            </div>

            {rows.length > 0 && (
              <div className="space-y-2">
                {rows.map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sk-border-strong)] px-4 py-2">
                    <span className="text-sm font-bold text-[var(--sk-text-3)]">{label}</span>
                    <span className="flex items-center gap-2 font-mono text-sm">{value}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sk-border-strong)] px-4 py-2">
              <span className="text-sm font-bold text-[var(--sk-text-3)]">Signature（{parsed.signature.length} 字符）</span>
              <span className="flex items-center gap-2 font-mono text-xs">
                <code className="max-w-md truncate">{parsed.signature}</code>
                <CopyButton text={parsed.signature} label="" className="px-2 py-1 text-xs" />
              </span>
            </div>
          </>
        ) : (
          <div className="flex min-h-[clamp(280px,48vh,560px)] flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--sk-border-strong)] text-sm text-[var(--sk-text-3)]">
            在左侧粘贴三段式 JWT，右侧实时展示 Header、Payload 与过期时间
          </div>
        )}
      </div>
    </div>
  )
}
