import CanvasNodeShell from './CanvasNodeShell';
import CanvasAudioPlayer from './CanvasAudioPlayer';
import { getCanvasAudioTranscript } from './CanvasAssets';
import FileUploadButton from '../ui/FileUploadButton';
import { downloadUrlWithFeedback } from '../../utils/downloadFeedback';

export default function AudioCanvasNode({ id, data, selected }) {
  const transcript = getCanvasAudioTranscript(data?.asset || { transcript: data?.transcript }, data?.nodeResults);
  const handleToolbarAction = (action) => {
    const asset = data?.asset;
    if (action !== 'download' || !asset?.url) return;
    void downloadUrlWithFeedback(asset.originalUrl || asset.original_url || asset.download_url || asset.downloadUrl || asset.url, asset.name || `${data?.label || '音频'}.mp3`);
  };
  return <CanvasNodeShell nodeType="audio" title={data?.label || '音频'} selected={selected} data={{ ...data, transcript, nodeId: id, onToolbarAction: handleToolbarAction }} onPromptChange={data?.onPromptChange} onAddReference={data?.onAddReference} onGenerate={data?.onGenerate}>
    {!data?.asset?.url && !transcript ? <div className="canvas-node__empty-state">{data?.asset?.liveMaterialAssetId ? <span>真人素材暂不可预览，节点与引用已保留</span> : <FileUploadButton className="nodrag nopan" onClick={() => data?.onSelectAsset?.(id, 'audio')}>从资产库选择</FileUploadButton>}</div>
      : <CanvasAudioPlayer key={data?.asset?.url || 'empty'} url={data?.asset?.url} name={data?.asset?.name} transcript={transcript} />}
  </CanvasNodeShell>;
}
