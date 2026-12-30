import { useMemo, useState } from 'react'
import { CopyButton } from '../../../shared/CopyButton'

type Mode = 'encode' | 'decode' | 'parse'

function urlEncode(text: string): string {
  return encodeURIComponent(text)
}

function urlDecode(text: string): string {
  return decodeURIComponent(text.replace(/\+/g, ' '))
}

interface ParsedUrl {
  href: string
  protocol: string
  host: string
  hostname: string
  port: string
  pathname: string
  search: string
  hash: string
  origin: string
  username: string
  password: string
  params: [string, string][]
}

function parseUrl(input: string): ParsedUrl | null {
  try {
    const u = new URL(input)
    return {
      href: u.href,
      protocol: u.protocol,
      host: u.host,
      hostname: u.hostname,
      port: u.port || '（默认）',
      pathname: u.pathname,
      search: u.search,
      hash: u.hash,
      origin: u.origin,
      username: u.username,
      password: u.password ? '******' : '',
      params: Array.from(u.searchParams.entries()),
    }
  } catch {
    return null
  }
}

export default function UrlTool() {
  const [mode, setMode] = useState<Mode>('encode')
  const [input, setInput] = useState('')
  const [result, setResult] = useState('')
  const [error, setError] = useState('')

  const parsed = useMemo(() => (mode === 'parse' && input ? parseUrl(input) : null), [mode, input])

  const handleConvert = () => {
    setError('')
    if (!input) {
      setResult('')
      return
    }
    try {
      setResult(mode === 'encode' ? urlEncode(input) : urlDecode(input))
    } catch (err) {
      setResult('')
      setError(err instanceof Error ? err.message : String(err))
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2.5">
        {(
          [
            ['encode', 'URL 编码'],
            ['decode', 'URL 解码'],
            ['parse', 'URL 解析'],
          ] as [Mode, string][]
        ).map(([m, label]) => (
          <button
            key={m}
            type="button"
            onClick={() => {
              setMode(m)
              setResult('')
              setError('')
            }}
            className={[
              'rounded-xl border border-[var(--sk-border-strong)] px-4 py-2 text-sm font-bold transition-colors',
              mode === m ? 'bg-[#2192EB] text-white border-transparent' : 'bg-[var(--sk-surface)] hover:bg-[#177FD1]/5',
            ].join(' ')}
          >
            {label}
          </button>
        ))}
        {mode !== 'parse' ? (
          <>
            <button
              type="button"
              onClick={handleConvert}
              className="rounded-xl border border-transparent bg-[#2192EB] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#177FD1]"
            >
              立即转换
            </button>
            <span className="ml-auto text-xs font-bold text-[var(--sk-text-3)]">
              {result ? `${new Blob([result]).size} 字符` : '等待转换'}
            </span>
          </>
        ) : (
          <span className="ml-auto text-xs font-bold text-[var(--sk-text-3)]">输入完整 URL 后自动实时拆解</span>
        )}
      </div>

      <div className="grid flex-1 gap-5 lg:grid-cols-2">
        <div className="flex flex-col">
          <label className="mb-2 block text-sm font-bold" htmlFor="url-input">
            {mode === 'parse' ? '输入完整 URL' : '输入内容'}
          </label>
          <textarea
            id="url-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            spellCheck={false}
            placeholder={
              mode === 'parse'
                ? '例如：https://user:pass@example.com:8080/path?q=hello world#section'
                : mode === 'encode'
                  ? '例如：https://example.com/?q=你好 世界'
                  : '例如：https%3A%2F%2Fexample.com%2F%3Fq%3D%E4%BD%A0%E5%A5%BD'
            }
            className="min-h-[clamp(260px,46vh,540px)] w-full flex-1 resize-y rounded-xl border border-[var(--sk-border-strong)] p-3.5 font-mono text-sm outline-none focus:border-[#2192EB]"
          />
        </div>

        <div className="flex flex-col">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-sm font-bold">{mode === 'parse' ? '解析详情' : '转换结果'}</span>
            {mode !== 'parse' && result && <CopyButton text={result} />}
          </div>

          {error && <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-bold text-red-600">{error}</div>}

          {mode !== 'parse' ? (
            <pre className="min-h-[clamp(260px,46vh,540px)] max-h-[65vh] flex-1 overflow-auto rounded-xl border border-[var(--sk-border-strong)] bg-black p-3.5 font-mono text-sm break-all leading-relaxed text-white">
              {result || '编解码结果将显示在这里'}
            </pre>
          ) : parsed ? (
            <div className="space-y-2 overflow-auto">
              {(
                [
                  ['完整地址', parsed.href],
                  ['协议', parsed.protocol],
                  ['主机', parsed.host],
                  ['域名', parsed.hostname],
                  ['端口', parsed.port],
                  ['路径', parsed.pathname],
                  ['查询字符串', parsed.search || '（无）'],
                  ['锚点', parsed.hash || '（无）'],
                  ['用户名', parsed.username || '（无）'],
                ] as [string, string][]
              ).map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-4 rounded-xl border border-[var(--sk-border-strong)] px-4 py-2">
                  <span className="w-24 shrink-0 text-sm font-bold text-[var(--sk-text-3)]">{label}</span>
                  <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                    <code className="truncate font-mono text-sm">{value}</code>
                    <CopyButton text={value} label="" className="px-2 py-1 text-xs" />
                  </span>
                </div>
              ))}
              {parsed.params.length > 0 && (
                <div className="rounded-xl border border-[var(--sk-border-strong)] px-4 py-2">
                  <div className="mb-2 text-sm font-bold text-[var(--sk-text-3)]">查询参数（{parsed.params.length}）</div>
                  {parsed.params.map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2 py-1">
                      <span className="font-mono text-sm font-bold">{k}</span>
                      <span className="flex min-w-0 flex-1 items-center justify-end gap-2">
                        <code className="truncate font-mono text-sm">{v}</code>
                        <CopyButton text={v} label="" className="px-2 py-1 text-xs" />
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : input !== '' ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm font-bold text-red-600">
              无法解析：请输入完整 URL（需包含协议，如 https://）
            </div>
          ) : (
            <div className="flex min-h-[clamp(260px,46vh,540px)] flex-1 items-center justify-center rounded-xl border border-dashed border-[var(--sk-border-strong)] text-sm text-[var(--sk-text-3)]">
              在左侧粘贴完整 URL 即可实时拆解字段与查询参数
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
