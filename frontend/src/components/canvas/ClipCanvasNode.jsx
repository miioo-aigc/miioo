import { Handle, Position, useNodeConnections } from '@xyflow/react';
import { CanvasNodeToolbarAnchor } from './CanvasNodeToolbar';
import { Scissors } from 'lucide-react';
import CanvasNodeHeader from './CanvasNodeHeader';
import { getCanvasMediaSize } from './CanvasMediaSize';
import { getCanvasImagePreview, getCanvasVideoPoster } from './CanvasMediaSources';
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

export default function ClipCanvasNode({ id, data, selected }) {
  const context = useContext(ClipContext);
  const [width,height] = (data.clip?.aspectRatio || '').split(':');
  const size = getCanvasMediaSize({ asset_type: 'video', width, height });
  const first = data.clip?.segments.find(s => ['image','video'].includes(s.type));
  const media = context?.nodes.find(n => n.id === first?.sourceId)?.data.asset;
  const cover = first?.type === 'image' ? getCanvasImagePreview(media) : getCanvasVideoPoster(media);
  const [failedCover, setFailedCover] = useState(null);
  const videoRef = useRef(null);
  const [host, visible] = useCanvasPreview(selected);
  const showCover = cover && cover !== failedCover;
  useCanvasMediaRelease(videoRef, visible && !showCover && Boolean(media?.url) && first?.type === 'video');
  const style = coverStyle(first?.visualTransform);
  const zoom = data.viewportZoom || 1;
  const seconds = Math.ceil((data.clip?.segments || []).reduce((end,s) => Math.max(end,(s.start || 0) + s.duration),0));
  return <div className={`canvas-node ${selected ? 'canvas-node--selected' : ''}`} data-node-type="video" data-media-sized={Boolean(size)} style={{ '--canvas-node-outline-width': `${2/zoom}px`, '--canvas-node-outline-offset': `${-1/zoom}px`, ...(size && { '--canvas-media-width': `${size.width}px`, '--canvas-media-height': `${size.height}px` }) }}>
    <CanvasNodeToolbarAnchor open={Boolean(context && selected && data.creationPanelOpen)} nodeType="clip" data={data} onAction={() => context?.open(id)} />
    <CanvasNodeHeader nodeType="clip" title={data.label} zoom={zoom} onRename={data.onRename} onStart={data.onRenameStart} selectOnClick />
    <div className="canvas-node__frame" data-connection-target={Boolean(data.connectionTarget)}>
      <Handle type="source" position={Position.Right} id="clip-output" isConnectable={false} style={{opacity:0,pointerEvents:'none'}} />
      <Handle type="target" position={Position.Left} id="clip-input" onPointerDown={e => data.onUpstreamConnectStart?.(id,e)} />
      <div ref={host} className="canvas-video flex self-stretch items-center justify-center">
        {!visible ? null : showCover ? <img loading="lazy" decoding="async" style={style} src={cover} alt="剪辑封面" onError={() => setFailedCover(cover)}/>
          : !media?.url ? <ClipPlaceholder /> : first?.type === 'image'
            ? <img loading="lazy" decoding="async" style={style} src={media.url} alt="剪辑封面"/>
            : <video ref={videoRef} muted playsInline preload="metadata" style={style} src={media.url}/>}
        {seconds > 0 && <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-black/70 px-2 py-1 text-xs text-white">{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</span>}
      </div>
    </div>
  </div>;
}
