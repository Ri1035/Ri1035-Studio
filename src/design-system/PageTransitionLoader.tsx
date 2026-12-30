import type { ReactNode } from 'react'

interface LoaderProps {
  label?: string
  hint?: string
  compact?: boolean
}

/**
 * 纯代码实现的晴蓝樱粉几何呼吸加载过渡态。
 * 用于顶层工坊与子工具懒加载切换，替代单调纯文字等待提示。
 */
export function PageTransitionLoader({
  label = '正在切换工作台',
  hint = '纯本地引擎按需就绪',
  compact = false,
}: LoaderProps) {
  return (
    <div
      className={`sk-page-loader${compact ? ' is-compact' : ''}`}
      role="status"
      aria-live="polite"
      aria-label={label}
    >
      <div className="sk-loader-orb" aria-hidden="true">
        <span className="sk-loader-ring is-outer" />
        <span className="sk-loader-ring is-inner" />
        <span className="sk-loader-core" />
      </div>
      <div className="sk-loader-copy">
        <strong className="sk-loader-title">{label}</strong>
        <span className="sk-loader-hint">{hint}</span>
      </div>
      <div className="sk-loader-bar" aria-hidden="true">
        <span className="sk-loader-bar-fill" />
      </div>
    </div>
  )
}

interface StageProps {
  /** 每次切换子工具/子模式时变化的唯一键，触发 GPU 弹簧入场与顶部微光丝 */
  transitionKey: string
  children: ReactNode
  className?: string
}

/**
 * 工坊内部子页面切换过渡容器（约 240ms GPU 硬件合成动画，零阻塞点击）。
 */
export function SubpageTransitionStage({ transitionKey, children, className = '' }: StageProps) {
  return (
    <div key={transitionKey} className={`sk-subpage-stage${className ? ` ${className}` : ''}`}>
      <span className="sk-subpage-sweep" aria-hidden="true" />
      {children}
    </div>
  )
}
