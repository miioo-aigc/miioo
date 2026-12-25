import AsyncImagePreview from '../AsyncImagePreview';
import CanvasNodeShell from './CanvasNodeShell';
import { getCanvasImagePreview, getCanvasOriginalImage, getCanvasVideoPoster } from './CanvasMediaSources';
import FileUploadButton from '../ui/FileUploadButton';
import CanvasVideoPlayer from './CanvasVideoPlayer';
import CanvasAudioPlayer from './CanvasAudioPlayer';
import { getCanvasAudioTranscript } from './CanvasAssets';
import { downloadUrlWithFeedback } from '../../utils/downloadFeedback';

export default function VideoCanvasNode({ id, data, selected }) {
  const playbackBlocked = data?.submissionLocked || data?.generationPending || data?.generating || data?.canvasEditOperation;
  const asset = data?.asset;
  const handleToolbarAction = (action) => {
    if (!asset?.url) return;
    if (action === 'download') {
      void downloadUrlWithFeedback(asset.originalUrl || asset.original_url || asset.download_url || asset.downloadUrl || asset.url, asset.name || `${data?.label || '视频'}.mp4`);
      return;
    }
    data?.onVideoEdit?.(id, action);
  };
  return <CanvasNodeShell nodeType="video" title={data?.label || '视频'} selected={selected} data={{ ...data, nodeId: id, onToolbarAction: handleToolbarAction, onPreview: data?.onPreview }} onPromptChange={data?.onPromptChange} onAddReference={data?.onAddReference} onGenerate={data?.onGenerate}>
    {asset?.url ? asset.asset_type === 'image'
      ? <AsyncImagePreview plain imageClassName="canvas-node__media" src={getCanvasImagePreview(asset)} fallbackSrc={getCanvasOriginalImage(asset)} imageStyle={{ objectFit: 'contain' }} alt={asset.name || '参考图片'} draggable={false} />
      : asset.asset_type === 'audio'
        ? <CanvasAudioPlayer key={asset.url} url={asset.url} name={asset.name} transcript={getCanvasAudioTranscript(asset)} />
        : <CanvasVideoPlayer key={asset.url} src={asset.url} poster={getCanvasVideoPoster(asset)} expiresIn={asset.expires_in} active={selected && !playbackBlocked} refreshSource={() => data.refreshVideoSource?.(asset)} />
      : <div className="canvas-node__empty-state">{asset?.liveMaterialAssetId ? <span>真人素材暂不可预览，节点与引用已保留</span> : <FileUploadButton className="nodrag nopan" onClick={() => data?.onSelectAsset?.(id, 'video')}>从资产中选择</FileUploadButton>}</div>}
  </CanvasNodeShell>;
}
