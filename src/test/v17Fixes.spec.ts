import { describe, expect, it } from 'vitest'
import { buildSafeOutputFileName } from '../engines/video/lib/outputName'
import { formatRelativeTime } from '../workspaces/devtools/lib/timeFormat'

describe('v1.7 音视频与开发工具缺陷回归', () => {
  it('音视频输出文件名保留原始文件前缀，绝不产出以点开头的空前缀文件名', () => {
    const wavFile = new File([new Uint8Array(8)], 'sample-tone.wav', { type: 'audio/wav' })
    expect(buildSafeOutputFileName(wavFile, 'input_1798613584906.wav', 'mp3')).toBe(
      'sample-tone.mp3',
    )

    const zhFile = new File([new Uint8Array(8)], '测试录屏.webm', { type: 'video/webm' })
    expect(buildSafeOutputFileName(zhFile, 'input_1798613584906.webm', 'mp4')).toBe('测试录屏.mp4')

    const fallback = buildSafeOutputFileName(undefined, 'input_1798613584906.wav', 'mp3')
    expect(fallback.startsWith('.')).toBe(false)
    expect(fallback.endsWith('.mp3')).toBe(true)
  })

  it('时间戳相对时间正负方向准确：过去显示「前」，未来显示「后」', () => {
    const now = new Date('2026-12-30T12:00:00Z').getTime()
    expect(formatRelativeTime(now - 3 * 86_400_000, now)).toBe('3 天前')
    expect(formatRelativeTime(now + 5 * 86_400_000, now)).toBe('5 天后')
    expect(formatRelativeTime(now - 2 * 3_600_000, now)).toBe('2 小时前')
    expect(formatRelativeTime(now + 15 * 60_000, now)).toBe('15 分钟后')
    expect(formatRelativeTime(now, now)).toBe('刚刚')
  })
})
