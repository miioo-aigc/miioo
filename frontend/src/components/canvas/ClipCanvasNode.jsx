import { Handle, Position, useNodeConnections } from '@xyflow/react';
import { CanvasNodeToolbarAnchor } from './CanvasNodeToolbar';
import { Scissors } from 'lucide-react';
import CanvasNodeHeader from './CanvasNodeHeader';
import { getCanvasMediaSize } from './CanvasMediaSize';
import { getClipCover } from './CanvasMediaSources';
import { useContext, createContext, useRef, useState } from 'react';
import { useCanvasPreview, useCanvasMediaRelease } from './UseCanvasPreview';
import { coverStyle } from '../../utils/CompositionTransform';

export const ClipContext = createContext(null);

function ClipPlaceholder() {
  const inputs = useNodeConnections({ handleType: 'target' });
  if (inputs.length) return <Scissors size={28} />;
  return (
    <div className="pointer-events-none flex flex-col items-center gap-3 px-2 text-center">
      <Scissors size={28} className="text-white/60" />
      <span className="text-[14px] text-white/50">连接素材开始剪辑</span>
    </div>
  );
}

export function ClipCover({ clip, nodes, fallback }) {
  const { first, media, cover } = getClipCover(clip, nodes);
  const [failedCover, setFailedCover] = useState(null);
  const [failedSource, setFailedSource] = useState(null);
  const videoRef = useRef(null);
  const showCover = cover && cover !== failedCover;
  const source = media?.url;
  const showSource = source && source !== failedSource && source !== failedCover;
  useCanvasMediaRelease(videoRef, !showCover && Boolean(showSource) && first?.type === 'video');
  const style = coverStyle(first?.visualTransform);
  if (showCover) return <img loading="lazy" decoding="async" draggable={false} style={style} src={cover} alt="剪辑封面" onError={() => setFailedCover(cover)} />;
  if (!showSource) return fallback;
  if (first.type === 'image') return <img loading="lazy" decoding="async" draggable={false} style={style} src={source} alt="剪辑封面" onError={() => setFailedSource(source)} />;
  return <video ref={videoRef} muted playsInline preload="metadata" style={style} src={source} onError={() => setFailedSource(source)} />;
}

export default function ClipCanvasNode({ id, data, selected }) {
  const context = useContext(ClipContext);
  const [width,height] = (data.clip?.aspectRatio || '').split(':');
  const size = getCanvasMediaSize({ asset_type: 'video', width, height });
  const [host, visible] = useCanvasPreview(selected);
  const zoom = data.viewportZoom || 1;
  const seconds = Math.ceil((data.clip?.segments || []).reduce((end,s) => Math.max(end,(s.start || 0) + s.duration),0));
  return <div className={`canvas-node ${selected ? 'canvas-node--selected' : ''}`} data-node-type="video" data-media-sized={Boolean(size)} style={{ '--canvas-node-outline-width': `${2/zoom}px`, '--canvas-node-outline-offset': `${-1/zoom}px`, ...(size && { '--canvas-media-width': `${size.width}px`, '--canvas-media-height': `${size.height}px` }) }}>
    <CanvasNodeToolbarAnchor open={Boolean(context && selected && data.creationPanelOpen)} nodeType="clip" data={data} onAction={() => context?.open(id)} />
    <CanvasNodeHeader nodeType="clip" title={data.label} zoom={zoom} onRename={data.onRename} onStart={data.onRenameStart} selectOnClick />
    <div className="canvas-node__frame" data-connection-target={Boolean(data.connectionTarget)}>
      <Handle type="source" position={Position.Right} id="clip-output" isConnectable={false} style={{opacity:0,pointerEvents:'none'}} />
      <Handle type="target" position={Position.Left} id="clip-input" onPointerDown={e => data.onUpstreamConnectStart?.(id,e)} />
      <div ref={host} className="canvas-video flex self-stretch items-center justify-center">
        {visible && <ClipCover clip={data.clip} nodes={context?.nodes} fallback={<ClipPlaceholder />} />}
        {seconds > 0 && <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-white">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>}
      </div>
    </div>
  </div>;
}
