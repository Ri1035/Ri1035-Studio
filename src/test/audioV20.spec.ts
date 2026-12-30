import { describe, expect, it } from 'vitest'
import { AI_MODELS } from '../engines/ai/modelHub'
import { TOOLS } from '../engines/video/data/tools'
import { resolveVideoWorkbench, TOTAL_VIDEO_WORKBENCHES, VIDEO_WORKBENCHES } from '../engines/video/data/workbenches'
import { encodeFloat32ToWavBlob } from '../engines/video/lib/audioCodec'
import { buildFastDenoiseFilter } from '../engines/video/lib/audioDenoise'
import { buildFastVocalFilter } from '../engines/video/lib/vocalSeparator'

describe('v2.0 音视频精简工作台（52→11）与音频降噪/人声分离引擎测试', () => {
  it('音视频工作台精简为 11 项且全量兼容所有 55 个工具路由（含历史两两互转重定向）', () => {
    expect(TOTAL_VIDEO_WORKBENCHES).toBe(11)
    expect(new Set(VIDEO_WORKBENCHES.map((w) => w.id)).size).toBe(11)

    for (const t of TOOLS) {
      if (t.id === 'gif-compress') continue
      const resolved = resolveVideoWorkbench(t.id)
      expect(resolved, `路由 ${t.id} 应能解析到对应工作台`).not.toBeNull()
    }

    expect(resolveVideoWorkbench('mov-to-mp4')).toMatchObject({
      workbench: { id: 'video-converter' },
      subToolId: 'video-converter',
      presetFormat: 'mp4',
    })
    expect(resolveVideoWorkbench('wav-to-flac')).toMatchObject({
      workbench: { id: 'audio-converter' },
      subToolId: 'audio-converter',
      presetFormat: 'flac',
    })
    expect(resolveVideoWorkbench('vocal-separation')).toMatchObject({
      workbench: { id: 'audio-extract' },
      subToolId: 'vocal-separation',
    })
    expect(resolveVideoWorkbench('audio-denoise')).toMatchObject({
      workbench: { id: 'audio-denoise' },
      subToolId: 'audio-denoise',
    })
  })

  it('buildFastDenoiseFilter 按场景预设与响度开关生成合法 FFmpeg 音频滤镜链', () => {
    const speech = buildFastDenoiseFilter({ preset: 'speech', noiseReductionDb: 18, voiceBoost: true })
    expect(speech).toContain('highpass=f=85')
    expect(speech).toContain('afftdn=nr=18')
    expect(speech).toContain('dynaudnorm')

    const hum = buildFastDenoiseFilter({ preset: 'hum', noiseReductionDb: 99, voiceBoost: false })
    expect(hum).toContain('afftdn=nr=40')
    expect(hum).not.toContain('dynaudnorm')
  })

  it('buildFastVocalFilter 分别生成纯伴奏与人声增强滤镜', () => {
    expect(buildFastVocalFilter('instrumental')).toContain('c0=c0-c1')
    expect(buildFastVocalFilter('vocals')).toContain('stereotools')
  })

  it('encodeFloat32ToWavBlob 输出规范 RIFF/WAVE 16-bit PCM 二进制头与数据长度', async () => {
    const chL = new Float32Array([0, 0.5, -0.5, 1.5, -1.5])
    const chR = new Float32Array([0, -0.25, 0.25, 0.5, -0.5])
    const blob = encodeFloat32ToWavBlob([chL, chR], 48000)
    expect(blob.type).toBe('audio/wav')
    expect(blob.size).toBe(44 + 5 * 2 * 2)

    const buf = await blob.arrayBuffer()
    const view = new DataView(buf)
    const riff = String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3))
    const wave = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11))
    expect(riff).toBe('RIFF')
    expect(wave).toBe('WAVE')
    expect(view.getUint16(22, true)).toBe(2) // stereo
    expect(view.getUint32(24, true)).toBe(48000) // sampleRate
    expect(view.getInt16(44 + 3 * 4, true)).toBe(32767) // clamped +1.5
    expect(view.getInt16(44 + 4 * 4, true)).toBe(-32768) // clamped -1.5
  })

  it('外挂模型中心完整纳管 5 套按需模型（含 DeepFilterNet3 与 UVR Kim_Vocal_2）', () => {
    const ids = AI_MODELS.map((m) => m.id)
    expect(ids).toEqual(['upscale', 'matte', 'lama', 'denoise', 'vocal-sep'])
    for (const m of AI_MODELS) {
      expect(m.downloadUrl).toMatch(/^https:\/\/pub-.*\.r2\.dev\//)
    }
  })
})
