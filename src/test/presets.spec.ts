import { describe, expect, it } from 'vitest'
import {
  ADV,
  PRESETS,
  SCHEMA,
  TEMPLATES,
  buildEngineOptions,
  getDefaultParamsForPreset,
} from '../engines/vector/presets'
import { useStudioTransfer } from '../shared/transferStore'

function collectBaseline(engine: 'precision' | 'vtracer' | 'potrace' | 'imagetracer', presetId: string) {
  const defaults = getDefaultParamsForPreset(engine, presetId)
  return buildEngineOptions(engine, presetId, defaults)
}

describe('KOKA-SVG 原版预设与模板基线守护', () => {
  it('vtracer 7 档预设名称与顺序完整一致', () => {
    expect(Object.keys(PRESETS.vtracer)).toEqual([
      'logo',
      'detail',
      'photo',
      'line',
      'poster',
      'pixel',
      'vmde',
    ])
  })

  it('precision 6 档预设完整一致', () => {
    expect(Object.keys(PRESETS.precision)).toEqual([
      'balanced',
      'cartoon',
      'minimal',
      'detail',
      'stacked',
      'flat',
    ])
    const balanced = collectBaseline('precision', 'balanced')
    expect(balanced.layout).toBe('cutout')
    expect(balanced.cleanLines).toBe(true)
    expect(balanced.fitCircles).toBe(true)
    expect(balanced.fitGradients).toBe(true)
  })

  it('vtracer 实测最优基线不被回退', () => {
    const logo = collectBaseline('vtracer', 'logo')
    expect(logo.filterSpeckle).toBe(8)
    expect(logo.layerDifference).toBe(16)
    expect(logo.pathPrecision).toBe(1)
    expect(logo.cornerThreshold).toBe(60)
    expect(logo.colorPrecision).toBe(8)
    expect(logo.lengthThreshold).toBe(4)
    expect(logo.hierarchical).toBe('cutout')
    expect(logo.simplify).toBe(1)

    const detail = collectBaseline('vtracer', 'detail')
    expect(detail.filterSpeckle).toBe(4)
    expect(detail.simplify).toBeUndefined()
    expect(detail.hierarchical).toBe('cutout')

    const vmde = collectBaseline('vtracer', 'vmde')
    expect(vmde.filterSpeckle).toBe(6)
    expect(vmde.pathPrecision).toBe(1)
    expect(vmde.hierarchical).toBe('cutout')

    const line = collectBaseline('vtracer', 'line')
    expect(line.simplify).toBeUndefined()
    expect(line.hierarchical).toBe('stacked')
  })

  it('面板兜底与下发守卫完整一致', () => {
    expect(SCHEMA.vtracer.find((d) => d.key === 'filterSpeckle')?.def).toBe(8)
    expect(SCHEMA.vtracer.find((d) => d.key === 'layerDifference')?.def).toBe(16)
    const cp = ADV.vtracer.find((d) => d.key === 'colorPrecision')
    const pp = ADV.vtracer.find((d) => d.key === 'pathPrecision')
    expect(cp?.type === 'range' && cp.def).toBe(8)
    expect(pp?.type === 'range' && pp.def).toBe(1)
    const logo = collectBaseline('vtracer', 'logo')
    expect(logo.watershedDetail).toBeUndefined()
    expect(logo.optimize).toBeUndefined()
  })

  it('6 套场景模板同源且完整无缺损', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual([
      'daily',
      'artwork',
      'lean',
      'faithful',
      'editable',
      'line',
    ])
    for (const tpl of TEMPLATES) {
      expect(tpl.adv.hierarchical).toBeTruthy()
      expect(tpl.adv.clustering).toBeTruthy()
      if (tpl.adv.hierarchical === 'cutout') {
        expect(tpl.post.edge ?? 0).toBe(0)
      }
    }
    const editable = TEMPLATES.find((t) => t.id === 'editable')
    expect(editable?.adv.hierarchical).toBe('stacked')
  })

  it('全站内存零拷贝流转总线正常工作并消费即清', () => {
    const f = new File(['abc'], 'demo.png', { type: 'image/png' })
    useStudioTransfer.getState().sendFile('vector-icon', f, 'test')
    const hit = useStudioTransfer.getState().consume('vector-icon')
    expect(hit?.files).toHaveLength(1)
    expect(hit?.files[0].name).toBe('demo.png')
    expect(useStudioTransfer.getState().consume('vector-icon')).toBeNull()
  })
})
