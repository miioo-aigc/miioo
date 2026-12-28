import { Component } from 'react';
import RenderDiagnostic from '../feedback/RenderDiagnostic';
import { renderDiagnostic } from '../feedback/RenderDiagnosticFormat';

export default class CanvasNodeBoundary extends Component {
  state = { failed: false, detail: '' };

  static getDerivedStateFromError() { return { failed: true }; }

  componentDidCatch(error, info) {
    console.error('[画布] 节点渲染异常', error, info);
    this.setState({ detail: renderDiagnostic(error, info) });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <div role="alert" className="w-60 rounded-lg border border-stroke-normal bg-surface-content-area p-4 text-center text-sm text-text-primary">
      <div>节点显示异常</div>
      <button type="button" className="nodrag nopan mt-2" onDoubleClick={event => event.stopPropagation()}
        onClick={event => { event.stopPropagation(); this.setState({ failed: false, detail: '' }); }}>重试显示</button>
      <RenderDiagnostic detail={this.state.detail} />
    </div>;
  }
}
