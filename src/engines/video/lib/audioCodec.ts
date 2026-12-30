/**
 * 浏览器本地音频解码、重采样与 WAV 无损封装工具。
 * 优先走原生 Web Audio API（零开销、毫秒级），遇到非常规视频容器时自动回退 FFmpeg 提取临时 WAV。
 */
import { runFFmpegTask } from './ffmpegEngine'

export interface DecodedAudioData {
  channels: Float32Array[]
  sampleRate: number
  durationSec: number
}

/** 将多声道 Float32Array PCM 数据无损封装为 16-bit PCM WAV Blob */
export function encodeFloat32ToWavBlob(channels: Float32Array[], sampleRate: number): Blob {
  const numChannels = Math.max(1, channels.length)
  const numFrames = channels[0]?.length ?? 0
  const bytesPerSample = 2
  const blockAlign = numChannels * bytesPerSample
  const dataSize = numFrames * blockAlign
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  const writeAscii = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i))
    }
  }

  writeAscii(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeAscii(8, 'WAVE')
  writeAscii(12, 'fmt ')
  view.setUint32(16, 16, true) // PCM chunk size
  view.setUint16(20, 1, true) // PCM format
  view.setUint16(22, numChannels, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 16, true) // 16-bit
  writeAscii(36, 'data')
  view.setUint32(40, dataSize, true)

  let offset = 44
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] ?? 0))
      view.setInt16(offset, sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767), true)
      offset += 2
    }
  }

  return new Blob([buffer], { type: 'audio/wav' })
}

/** 从任意 AudioBuffer 提取并重采样到目标采样率与声道数 */
async function resampleAudioBuffer(
  decoded: AudioBuffer,
  targetSampleRate: number,
  targetChannels: 1 | 2 | 'keep',
): Promise<DecodedAudioData> {
  const outChannels =
    targetChannels === 'keep' ? Math.min(2, Math.max(1, decoded.numberOfChannels)) : targetChannels

  if (decoded.sampleRate === targetSampleRate && decoded.numberOfChannels === outChannels) {
    const channels: Float32Array[] = []
    for (let c = 0; c < outChannels; c++) {
      channels.push(new Float32Array(decoded.getChannelData(c)))
    }
    return { channels, sampleRate: targetSampleRate, durationSec: decoded.duration }
  }

  const outLength = Math.max(1, Math.ceil(decoded.duration * targetSampleRate))
  const offline = new OfflineAudioContext(outChannels, outLength, targetSampleRate)
  const source = offline.createBufferSource()
  source.buffer = decoded
  source.connect(offline.destination)
  source.start(0)
  const rendered = await offline.startRendering()

  const channels: Float32Array[] = []
  for (let c = 0; c < outChannels; c++) {
    channels.push(new Float32Array(rendered.getChannelData(c)))
  }
  return { channels, sampleRate: targetSampleRate, durationSec: rendered.duration }
}

/**
 * 解码任意音视频文件为指定采样率与声道数的 Float32 PCM 数组。
 * - 优先走 Web Audio decodeAudioData（毫秒级）；
 * - 若浏览器无法直接解码（如 MKV/AVI/特殊编码），自动通过 FFmpeg 抽取临时 WAV 再解码。
 */
export async function decodeMediaToPcm(
  file: File | Blob,
  targetSampleRate: number,
  targetChannels: 1 | 2 | 'keep',
  onStage?: (msg: string) => void,
): Promise<DecodedAudioData> {
  const AudioCtx =
    window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
  if (!AudioCtx) {
    throw new Error('当前浏览器不支持 Web Audio API')
  }

  const tryDecodeBytes = async (arrayBuffer: ArrayBuffer): Promise<AudioBuffer> => {
    const ctx = new AudioCtx()
    try {
      return await ctx.decodeAudioData(arrayBuffer.slice(0))
    } finally {
      await ctx.close().catch(() => undefined)
    }
  }

  onStage?.('正在解码音频轨道…')
  try {
    const raw = await file.arrayBuffer()
    const decoded = await tryDecodeBytes(raw)
    return await resampleAudioBuffer(decoded, targetSampleRate, targetChannels)
  } catch {
    // 容器格式不被原生 Web Audio 支持（如 MKV / AVI / WMA），回退用 FFmpeg 提取标准 PCM WAV
    onStage?.('通过 FFmpeg 抽取音频流并重采样…')
    const ext = file instanceof File ? file.name.split('.').pop() || 'bin' : 'bin'
    const inName = `decode_in_${Date.now()}.${ext}`
    const outName = `decode_out_${Date.now()}.wav`
    const chArgs = targetChannels === 'keep' ? [] : ['-ac', String(targetChannels)]
    const wavBlob = await runFFmpegTask({
      inputFiles: [{ name: inName, file }],
      args: ['-i', inName, '-vn', '-ar', String(targetSampleRate), ...chArgs, '-acodec', 'pcm_s16le', outName],
      outputName: outName,
    })
    const decoded = await tryDecodeBytes(await wavBlob.arrayBuffer())
    return await resampleAudioBuffer(decoded, targetSampleRate, targetChannels)
  }
}

/** 将 WAV Blob 按用户需求转为 MP3 / FLAC，或原样无损返回 WAV */
export async function convertWavBlobIfNeeded(
  wavBlob: Blob,
  format: 'wav' | 'mp3' | 'flac',
  bitrate = '192k',
): Promise<Blob> {
  if (format === 'wav') return wavBlob
  const inName = `enc_in_${Date.now()}.wav`
  const outName = `enc_out_${Date.now()}.${format}`
  const args =
    format === 'mp3'
      ? ['-i', inName, '-vn', '-acodec', 'libmp3lame', '-b:a', bitrate, outName]
      : ['-i', inName, '-vn', '-acodec', 'flac', outName]
  return runFFmpegTask({
    inputFiles: [{ name: inName, file: wavBlob }],
    args,
    outputName: outName,
  })
}
