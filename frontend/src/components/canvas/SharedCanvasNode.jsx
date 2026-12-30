import SharedMedia from './SharedMedia';
import { useRef } from 'react';
import { Scissors } from 'lucide-react';
import { getCanvasImagePreview, getCanvasVideoPoster } from './CanvasMediaSources';
import { useCanvasTextOverflow } from './UseCanvasTextOverflow';
import { useCanvasTextWheel } from './UseCanvasTextWheel';
import { Handle, Position, useViewport } from '@xyflow/react';
import { safeCanvasMediaUrl } from './CanvasShareDocument';
import CanvasNodeHeader from './CanvasNodeHeader';
import CanvasTextResult from './CanvasTextResult';
import CanvasAudioPlayer from './CanvasAudioPlayer';
import './canvas-nodes.css';

const text = (value) => typeof value === 'string' ? value : '';

export default function SharedCanvasNode({ data }) {
  const textRef = useRef(null);
  useCanvasTextOverflow(textRef);
  useCanvasTextWheel(textRef);
  const { zoom } = useViewport();
  const { asset, mediaType, mediaSize } = data;
  const nodeType = data.nodeType || mediaType || 'text';
  const isMedia = ['image', 'video', 'audio'].includes(nodeType);
  const unavailable = (isMedia && (!asset || asset.availability !== 'ready'));
  const preview = safeCanvasMediaUrl(asset?.preview_url);
  const poster = getCanvasVideoPoster({ thumbnail_url: safeCanvasMediaUrl(asset?.thumbnail_url), poster_url: safeCanvasMediaUrl(asset?.poster_url) });
  const image = getCanvasImagePreview({ thumbnail_url: safeCanvasMediaUrl(asset?.thumbnail_url), preview_url: preview, original_url: safeCanvasMediaUrl(asset?.original_url) });
  const missing = <div className="canvas-node__empty-state"><span className="text-[13px] text-text-hint">{data.assetId ? '素材暂不可用' : '暂无内容'}</span></div>;
  let content;
  if (nodeType === 'clip') {
    const coverData = { ...data, asset: data.coverAsset };
    content = data.coverUrl
      ? <SharedMedia key={JSON.stringify([data.coverUrl, data.coverOriginalUrl])}
        data={coverData} src={data.coverUrl} original={data.coverOriginalUrl} />
      : <div className="canvas-video flex self-stretch items-center justify-center"><Scissors size={28} /></div>;
  } else if (!isMedia) {
    content = <div ref={textRef} data-text-preview="true" className="canvas-node__text-content nodrag nopan" style={{ pointerEvents: 'auto', overscrollBehavior: 'contain' }} aria-label="文本内容">{text(data.content) ? <CanvasTextResult content={data.content} /> : <span className="canvas-node__text-placeholder">暂无内容</span>}</div>;
  } else if (unavailable) content = missing;
  else if (mediaType === 'image' || mediaType === 'video') {
    const original = safeCanvasMediaUrl(asset.original_url);
    const src = mediaType === 'video' ? preview || original : image || original;
    content = src || poster ? <SharedMedia key={JSON.stringify([src, original, poster])} data={data} src={src} original={original} poster={poster} /> : missing;
  }
  else if (mediaType === 'audio' && preview) content = <CanvasAudioPlayer key={preview} url={preview} name={asset.title} transcript={text(data.transcript)} />;
  else content = missing;
  return (
    <article className="canvas-node" data-node-type={nodeType === 'clip' ? 'video' : nodeType} data-media-sized={nodeType === 'clip' || Boolean(data.assetId && ['image', 'video'].includes(nodeType))}
      style={{ '--canvas-media-width': mediaSize.width + 'px', '--canvas-media-height': mediaSize.height + 'px' }}>
      <CanvasNodeHeader nodeType={nodeType} title={text(data.label) || text(asset?.title) || '画布节点'} zoom={zoom} />
      <div className="canvas-node__frame" data-state="default">
        <Handle type="target" position={Position.Left} isConnectable={false} className="canvas-node__port" />
        {content}
        <Handle type="source" position={Position.Right} isConnectable={false} className="canvas-node__port" />
      </div>
    </article>
  );
}
