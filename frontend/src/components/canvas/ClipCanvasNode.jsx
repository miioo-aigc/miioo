import { Handle, Position, NodeToolbar } from '@xyflow/react';
import { Scissors } from 'lucide-react';
import CanvasNodeHeader from './CanvasNodeHeader';
import { getCanvasMediaSize } from './CanvasMediaSize';
import { useContext, createContext } from 'react';

export const ClipContext = createContext(null);

export default function ClipCanvasNode({ id, data, selected }) {
  const context = useContext(ClipContext);
  const [width,height] = (data.clip?.aspectRatio || '').split(':');
  const size = getCanvasMediaSize({ asset_type: 'video', width, height });
  const first = data.clip?.segments.find(s => ['image','video'].includes(s.type));
  const media = context?.nodes.find(n => n.id === first?.sourceId)?.data.asset;
  const zoom = data.viewportZoom || 1;
  const seconds = Math.ceil((data.clip?.segments || []).reduce((end,s) => Math.max(end,(s.start || 0) + s.duration),0));
  return <div className={`canvas-node ${selected ? 'canvas-node--selected' : ''}`} data-node-type="video" data-media-sized={Boolean(size)} style={{ '--canvas-node-outline-width': `${2/zoom}px`, '--canvas-node-outline-offset': `${-1/zoom}px`, ...(size && { '--canvas-media-width': `${size.width}px`, '--canvas-media-height': `${size.height}px` }) }}>
    <NodeToolbar isVisible={Boolean(context && selected && data.creationPanelOpen)} offset={14}>
      <button className="flex items-center gap-2 rounded-medium bg-surface-modal px-4 py-2 text-sm text-text-primary" onClick={() => context.open(id)}><Scissors size={16}/>进入剪辑模式</button>
    </NodeToolbar>
    <CanvasNodeHeader nodeType="clip" title={data.label} zoom={zoom} onRename={data.onRename} onStart={data.onRenameStart} selectOnClick />
    <div className="canvas-node__frame" data-connection-target={Boolean(data.connectionTarget)}>
      <Handle type="source" position={Position.Right} id="clip-output" isConnectable={false} style={{opacity:0,pointerEvents:'none'}} />
      <Handle type="target" position={Position.Left} id="clip-input" onPointerDown={e => data.onUpstreamConnectStart?.(id,e)} />
      <div className="canvas-node__result-body flex items-center justify-center">
        {media?.url ? first.type === 'image' ? <img className="size-full object-contain" src={media.url} alt="剪辑封面"/> : <video muted playsInline preload="metadata" className="size-full object-contain" src={media.url} poster={media.poster_url}/> : <Scissors size={28}/>}
        {context && seconds > 0 && <button className="nodrag absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-white" onClick={() => context.open(id,true)}>预览 {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</button>}
        <div id={`clip-preview-${id}`} className="nodrag nopan nowheel absolute inset-0 empty:hidden"/>
      </div>
    </div>
  </div>;
}
