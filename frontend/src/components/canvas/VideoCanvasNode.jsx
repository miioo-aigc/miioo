import AsyncImagePreview from '../AsyncImagePreview';
import { useMemo } from 'react';
import { imageResolver } from './CanvasPreviewRefresh';
import { RotateCcw } from 'lucide-react';
import CanvasNodeShell from './CanvasNodeShell';
import { getCanvasImagePreview, getCanvasOriginalImage, getCanvasVideoPoster } from './CanvasMediaSources';
import FileUploadButton from '../ui/FileUploadButton';
import CanvasVideoPlayer from './CanvasVideoPlayer';
import CanvasAudioPlayer from './CanvasAudioPlayer';
import { getCanvasAudioTranscript } from './CanvasAssets';
import { downloadCanvasMedia } from './CanvasMediaDownload';

export default function VideoCanvasNode({ id, data, selected }) {
  const playbackBlocked = data?.submissionLocked || data?.generationPending || data?.generating || data?.canvasEditOperation;
  const asset = data?.asset;
  const resolveSrc = useMemo(() => imageResolver(asset, data.refreshMediaSource), [asset, data.refreshMediaSource]);
  const handleToolbarAction = (action) => {
    if (!asset?.url) return;
    if (action === 'download') {
      void downloadCanvasMedia(data.downloadCanvasId, asset, asset.name || `${data?.label || '视频'}.mp4`);
      return;
    }
    data?.onVideoEdit?.(id, action);
  };
  const busy = data.videoTasks?.some(task => task.phase === 'busy');
  return <CanvasNodeShell nodeType="video" title={data?.label || '视频'} selected={selected} data={{ ...data, generationMessage: busy ? '视频处理中…' : data.generationMessage, nodeId: id, onToolbarAction: handleToolbarAction, onPreview: data?.onPreview }} onPromptChange={data?.onPromptChange} onAddReference={data?.onAddReference} onGenerate={data?.onGenerate}>
    {!playbackBlocked && data.videoTasks?.some(task => task.retry) && <div className="nodrag nopan absolute top-2 left-2 z-10 flex flex-col gap-1">
      {data.videoTasks.filter(task => task.retry).map(task => <button type="button" key={task.executionId}
        className="flex items-center gap-1 rounded-md bg-black/80 px-3 py-2 text-xs text-white hover:bg-black"
        onClick={event => { event.stopPropagation(); void task.retry(); }}>
        <RotateCcw size={14}/>恢复{task.operation === 'video.upscale' ? '智能超清' : '去字幕'}任务
      </button>)}
    </div>}
    {asset?.url ? asset.asset_type === 'image'
      ? <AsyncImagePreview plain resolveSrc={resolveSrc} recoverOnce={!!resolveSrc} imageClassName="canvas-node__media" src={getCanvasImagePreview(asset)} fallbackSrc={getCanvasOriginalImage(asset)} imageStyle={{ objectFit: 'contain' }} alt={asset.name || '参考图片'} draggable={false} />
      : asset.asset_type === 'audio'
        ? <CanvasAudioPlayer key={asset.url} asset={asset} refresh={data.refreshMediaSource} url={asset.url} name={asset.name} transcript={getCanvasAudioTranscript(asset)} />
        : <CanvasVideoPlayer key={asset.url} src={asset.url} poster={getCanvasVideoPoster(asset)} asset={asset} active={selected && !playbackBlocked} refreshSource={() => data.refreshVideoSource?.(asset)} />
      : <div className="canvas-node__empty-state">{asset?.liveMaterialAssetId ? <span>真人素材暂不可预览，节点与引用已保留</span> : <FileUploadButton className="nodrag nopan" onClick={() => data?.onSelectAsset?.(id, 'video')}>从资产中选择</FileUploadButton>}</div>}
  </CanvasNodeShell>;
}
