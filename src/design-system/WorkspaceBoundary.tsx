import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RotateCcw } from 'lucide-react'

interface Props {
  name: string
  children: ReactNode
}

interface State {
  error: Error | null
}

/**
 * 工坊级错误边界：单个工坊运行时异常只隔离当前视图，不拖垮顶栏与其他工坊。
 */
export class WorkspaceBoundary extends Component<Props, State> {
  state: State = { error: null }

  static getDerivedStateFromError(error: Error): State {
    return { error }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[WorkspaceBoundary:${this.props.name}]`, error, info.componentStack)
  }

  private handleReset = () => {
    this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children

    return (
      <div className="sk-boundary">
        <div className="sk-boundary-card">
          <div className="sk-boundary-icon">
            <AlertTriangle size={24} />
          </div>
          <h2 className="sk-boundary-title">「{this.props.name}」发生异常</h2>
          <p className="sk-boundary-desc">
            该异常已隔离在当前工坊内，其他工坊与本地缓存未受影响。你可以重置本工坊或切换至其他工作台。
          </p>
          <pre className="sk-boundary-detail">{this.state.error.message || String(this.state.error)}</pre>
          <div className="sk-boundary-actions">
            <button type="button" className="sk-btn sk-btn-primary" onClick={this.handleReset}>
              <RotateCcw size={14} /> 重置当前工坊
            </button>
            <button
              type="button"
              className="sk-btn sk-btn-ghost"
              onClick={() => {
                this.setState({ error: null })
                window.history.pushState({}, '', '/')
                window.dispatchEvent(new PopStateEvent('popstate'))
              }}
            >
              <Home size={14} /> 返回矢量与图标
            </button>
          </div>
        </div>
      </div>
    )
  }
}
