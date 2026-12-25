import { BaseEdge, EdgeLabelRenderer, Handle, Position, getBezierPath } from '@xyflow/react';
import { Unlink, Video } from 'lucide-react';
import CanvasGenerationLoading, { CanvasGenerationFallback } from './CanvasGenerationLoading';
import CanvasEffectBoundary from './CanvasEffectBoundary';

export function ClipOutput({data:{exportJob:job}}) {
  return <div className="canvas-node" data-node-type="video">
    <Handle type="target" position={Position.Left} isConnectable={false}/>
    <div className="canvas-node__frame flex flex-col items-center justify-center gap-3" role="status">
      {job.phase === 'busy' ? <CanvasEffectBoundary fallback={<CanvasGenerationFallback message="成片生成中…"/>}>
        <CanvasGenerationLoading key={job.executionId} message="成片生成中…"/>
      </CanvasEffectBoundary> : <><Video/>{job.phase === 'unknown' ? '导出状态待确认' : '成片导出失败'}</>}
      {job.phase==='failed' && <span className="px-3 text-xs text-white/60">{job.errorMessage || (job.errorCode==='INPUT_INVALID' ? '输入无效，请检查素材和片段时长' : '请检查剪辑工程')}</span>}
      {job.dismiss && <button type="button" className="nodrag nopan rounded bg-white/10 px-3 py-1 hover:bg-white/20" onClick={e=>{e.stopPropagation();job.dismiss();}}>删除失败节点</button>}
      {job.retry && <button type="button" className="nodrag nopan rounded bg-white/10 px-3 py-1 hover:bg-white/20" onClick={e=>{e.stopPropagation();job.retry();}}>{job.phase === 'unknown' ? '重新查询' : '恢复原任务'}</button>}
    </div>
  </div>;
}

export function ClipSourceEdge(props) {
  const [path,x,y] = getBezierPath(props);
  return <><BaseEdge path={path} style={{stroke:'#929292',strokeDasharray:'6 4'}}/>
    {props.data.disconnect && <EdgeLabelRenderer><button type="button" title="断开来源" aria-label="断开来源" className="nodrag nopan absolute rounded-full bg-neutral-800 p-1 text-white hover:bg-neutral-600" style={{pointerEvents:'all',transform:`translate(-50%,-50%) translate(${x}px,${y}px)`}} onClick={props.data.disconnect}><Unlink size={14}/></button></EdgeLabelRenderer>}
  </>;
}
