import { useEffect, useRef } from 'react'

interface Props {
  theme: 'light' | 'dark'
}

interface Particle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  kind: 'dot' | 'spark' | 'ring'
  colorIdx: number
  phase: number
  phaseSpeed: number
  baseAlpha: number
}

interface BurstParticle {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  life: number
  maxLife: number
  colorIdx: number
}

interface Ripple {
  x: number
  y: number
  r: number
  maxR: number
  life: number
  maxLife: number
  colorIdx: number
}

const LIGHT_RGB = [
  '33, 146, 235',   // #2192EB 清透主蓝
  '255, 108, 138',  // #FF7B95 珊瑚亮粉（浅底微提饱和度）
  '56, 178, 245',   // 晴空亮蓝
  '244, 125, 168',  // 樱花明粉
] as const

const DARK_RGB = [
  '125, 206, 250',  // 暗色高光晴蓝
  '255, 143, 168',  // 暗色珊瑚樱粉
  '177, 224, 246',  // #B1E0F6
  '250, 193, 215',  // #FAC1D7
] as const

function drawFourPointSpark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  const outer = r * 2.15
  const inner = r * 0.62
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    const rad = i % 2 === 0 ? outer : inner
    const px = x + Math.cos(angle) * rad
    const py = y + Math.sin(angle) * rad
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fill()
}

/**
 * 个人主页专属晴蓝樱粉交互粒子画布：
 * - 零外部依赖原生 Canvas，自动匹配明/暗主题与 DPR
 * - 支持微光星尘漂浮、近邻星网连线、鼠标柔性引力与点击星爆微光涟漪
 * - 自动在后台标签页停帧并尊重 prefers-reduced-motion 无障碍偏好
 */
export function HomeParticlesCanvas({ theme }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const themeRef = useRef<'light' | 'dark'>(theme)

  useEffect(() => {
    themeRef.current = theme
  }, [theme])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const reduceMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches

    let width = 0
    let height = 0
    let dpr = 1
    let particles: Particle[] = []
    const bursts: BurstParticle[] = []
    const ripples: Ripple[] = []
    const pointer = { x: -9999, y: -9999, active: false }
    let rafId = 0
    let paused = false

    const spawnParticles = (w: number, h: number) => {
      const targetCount = w < 640 ? 28 : w < 1080 ? 46 : 68
      particles = Array.from({ length: targetCount }, (_, i) => {
        const angle = Math.random() * Math.PI * 2
        const speed = 0.18 + Math.random() * 0.36
        const roll = i % 10
        const kind: Particle['kind'] = roll < 5 ? 'dot' : roll < 8 ? 'spark' : 'ring'
        return {
          x: Math.random() * w,
          y: Math.random() * h,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.05,
          r: kind === 'ring' ? 3.0 + Math.random() * 2.8 : 1.9 + Math.random() * 2.5,
          kind,
          colorIdx: i % 4,
          phase: Math.random() * Math.PI * 2,
          phaseSpeed: 0.014 + Math.random() * 0.02,
          baseAlpha: 0.42 + Math.random() * 0.38,
        }
      })
    }

    const resize = () => {
      const rect = canvas.getBoundingClientRect()
      const nextW = Math.max(1, Math.round(rect.width))
      const nextH = Math.max(1, Math.round(rect.height))
      dpr = Math.min(window.devicePixelRatio || 1, 2)
      width = nextW
      height = nextH
      canvas.width = Math.round(nextW * dpr)
      canvas.height = Math.round(nextH * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      if (particles.length === 0) {
        spawnParticles(width, height)
      } else {
        for (const p of particles) {
          p.x = Math.min(width, Math.max(0, p.x))
          p.y = Math.min(height, Math.max(0, p.y))
        }
      }
    }

    resize()

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(resize) : null
    ro?.observe(canvas)

    const onPointerMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (x >= 0 && y >= 0 && x <= rect.width && y <= rect.height) {
        pointer.x = x
        pointer.y = y
        pointer.active = true
      } else {
        pointer.active = false
      }
    }

    const onPointerLeave = () => {
      pointer.active = false
    }

    const onPointerDown = (e: PointerEvent) => {
      if (reduceMotion) return
      const rect = canvas.getBoundingClientRect()
      const x = e.clientX - rect.left
      const y = e.clientY - rect.top
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return
      const cIdx = Math.random() < 0.5 ? 0 : 1
      ripples.push({ x, y, r: 6, maxR: 72, life: 0, maxLife: 40, colorIdx: cIdx })
      for (let i = 0; i < 10; i++) {
        const ang = (Math.PI * 2 * i) / 10 + (Math.random() - 0.5) * 0.35
        const spd = 1.1 + Math.random() * 2.2
        bursts.push({
          x,
          y,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: 1.4 + Math.random() * 1.9,
          life: 0,
          maxLife: 34 + Math.floor(Math.random() * 18),
          colorIdx: i % 4,
        })
      }
      if (bursts.length > 80) bursts.splice(0, bursts.length - 80)
      if (ripples.length > 8) ripples.splice(0, ripples.length - 8)
    }

    const onVisibility = () => {
      paused = document.hidden
      if (!paused && !reduceMotion && !rafId) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('pointerleave', onPointerLeave, { passive: true })
    window.addEventListener('pointerdown', onPointerDown, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)

    const renderFrame = () => {
      rafId = 0
      if (paused) return

      ctx.clearRect(0, 0, width, height)
      const isDark = themeRef.current === 'dark'
      const palette = isDark ? DARK_RGB : LIGHT_RGB
      const linkMaxDist = width < 640 ? 105 : 142
      const mouseMaxDist = 178
      const alphaScale = isDark ? 1.1 : 1.18

      // 1. 更新粒子位置与柔和鼠标引力
      if (!reduceMotion) {
        for (const p of particles) {
          p.phase += p.phaseSpeed
          if (pointer.active) {
            const dx = pointer.x - p.x
            const dy = pointer.y - p.y
            const d2 = dx * dx + dy * dy
            if (d2 > 225 && d2 < mouseMaxDist * mouseMaxDist) {
              const dist = Math.sqrt(d2)
              const pull = (1 - dist / mouseMaxDist) * 0.022
              p.vx += (dx / dist) * pull
              p.vy += (dy / dist) * pull
            }
          }

          // 温和阻尼，维持轻盈缓慢的星尘流速
          const speed = Math.hypot(p.vx, p.vy)
          if (speed > 0.72) {
            p.vx *= 0.96
            p.vy *= 0.96
          } else if (speed < 0.14) {
            p.vx *= 1.02
            p.vy *= 1.02
          }

          p.x += p.vx
          p.y += p.vy

          if (p.x < -16) p.x = width + 16
          else if (p.x > width + 16) p.x = -16
          if (p.y < -16) p.y = height + 16
          else if (p.y > height + 16) p.y = -16
        }
      }

      // 2. 近邻星尘细连线
      ctx.lineWidth = 0.85
      for (let i = 0; i < particles.length; i++) {
        const a = particles[i]
        for (let j = i + 1; j < particles.length; j++) {
          const b = particles[j]
          const dx = a.x - b.x
          const dy = a.y - b.y
          const dist = Math.hypot(dx, dy)
          if (dist < linkMaxDist) {
            const t = 1 - dist / linkMaxDist
            const lineAlpha = t * (isDark ? 0.26 : 0.28)
            ctx.strokeStyle = `rgba(${palette[a.colorIdx]}, ${lineAlpha.toFixed(3)})`
            ctx.beginPath()
            ctx.moveTo(a.x, a.y)
            ctx.lineTo(b.x, b.y)
            ctx.stroke()
          }
        }
      }

      // 3. 光标星网连线
      if (pointer.active && !reduceMotion) {
        ctx.lineWidth = 1
        for (const p of particles) {
          const dist = Math.hypot(pointer.x - p.x, pointer.y - p.y)
          if (dist < mouseMaxDist) {
            const t = 1 - dist / mouseMaxDist
            ctx.strokeStyle = `rgba(${palette[p.colorIdx]}, ${(t * (isDark ? 0.42 : 0.44)).toFixed(3)})`
            ctx.beginPath()
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(pointer.x, pointer.y)
            ctx.stroke()
          }
        }
      }

      // 4. 绘制三态粒子（微光圆点 / 四角星芒 / 镂空微环）
      for (const p of particles) {
        const twinkle = 0.65 + 0.35 * Math.sin(p.phase)
        const alpha = Math.min(0.88, p.baseAlpha * twinkle * alphaScale)
        const rgb = palette[p.colorIdx]

        if (p.kind === 'ring') {
          ctx.strokeStyle = `rgba(${rgb}, ${(alpha * 0.85).toFixed(3)})`
          ctx.lineWidth = 1.25
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.stroke()
        } else if (p.kind === 'spark') {
          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`
          drawFourPointSpark(ctx, p.x, p.y, p.r)
        } else {
          // 柔和外光晕 + 实心星点
          ctx.fillStyle = `rgba(${rgb}, ${(alpha * 0.22).toFixed(3)})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r * 2.5, 0, Math.PI * 2)
          ctx.fill()

          ctx.fillStyle = `rgba(${rgb}, ${alpha.toFixed(3)})`
          ctx.beginPath()
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
          ctx.fill()
        }
      }

      // 5. 绘制点击微光扩散涟漪
      for (let i = ripples.length - 1; i >= 0; i--) {
        const rp = ripples[i]
        rp.life += 1
        if (rp.life >= rp.maxLife) {
          ripples.splice(i, 1)
          continue
        }
        const prog = rp.life / rp.maxLife
        const eased = 1 - (1 - prog) * (1 - prog)
        const rad = rp.r + (rp.maxR - rp.r) * eased
        const alpha = (1 - prog) * (isDark ? 0.48 : 0.52)
        ctx.strokeStyle = `rgba(${palette[rp.colorIdx]}, ${alpha.toFixed(3)})`
        ctx.lineWidth = 1.6
        ctx.beginPath()
        ctx.arc(rp.x, rp.y, rad, 0, Math.PI * 2)
        ctx.stroke()
      }

      // 6. 绘制点击星爆微光粒子
      for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i]
        b.life += 1
        if (b.life >= b.maxLife) {
          bursts.splice(i, 1)
          continue
        }
        b.x += b.vx
        b.y += b.vy
        b.vx *= 0.94
        b.vy *= 0.94
        const alpha = (1 - b.life / b.maxLife) * (isDark ? 0.85 : 0.72)
        ctx.fillStyle = `rgba(${palette[b.colorIdx]}, ${alpha.toFixed(3)})`
        drawFourPointSpark(ctx, b.x, b.y, b.r)
      }

      if (!reduceMotion) {
        rafId = window.requestAnimationFrame(renderFrame)
      }
    }

    rafId = window.requestAnimationFrame(renderFrame)

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId)
      ro?.disconnect()
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerleave', onPointerLeave)
      window.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [])

  return <canvas ref={canvasRef} className="ws-particles-canvas" aria-hidden="true" />
}
