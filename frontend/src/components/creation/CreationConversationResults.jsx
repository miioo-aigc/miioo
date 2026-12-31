import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MeshGradient } from '@paper-design/shaders-react';
import { Download, Film, ImagePlus } from 'lucide-react';
import { awaitingAudioHistory, isGenerating } from '../../api/CreationConversationAdapter';
import { getAuthSessionGeneration } from '../../api/request';
import { useCreationModelName } from '../../hooks/useCreationModelName';
import { VideoEditSubmissionContext } from '../video-edit/VideoEditSubmissionContext';
import VideoEditIcon from '../video-edit/VideoEditIcon';
import VideoUpscaleModal from '../video-edit/VideoUpscaleModal';
import VideoSubtitleModal from '../video-edit/VideoSubtitleModal';
import VideoFrameModal from '../video-edit/VideoFrameModal';
import VideoTrimModal from '../video-edit/VideoTrimModal';
import { resolvePublicErrorMessage } from '../../utils/ProviderModelMessages.js';
import { Button } from '../ui';
import LoadingAnimation from '../LoadingAnimation';
import AsyncImagePreview from '../AsyncImagePreview';
import ImageDetailModal from '../ImageDetailModal';
import CreationVideoDetailModal from '../CreationVideoDetailModal';
import LocalImageEditor from '../image-edit/LocalImageEditor';
import ImageEditIcon from '../image-edit/ImageEditIcon';
import CreationAudioDetailModal from './CreationAudioDetailModal';
import CreationAudioResultCard from './CreationAudioResultCard';
import CreationCardToolbar from './CreationCardToolbar';
import CreationCardActionButton from './CreationCardActionButton';
import CreationReEditIcon from './CreationReEditIcon';
import CreationSaveAssetIcon from './CreationSaveAssetIcon';
import RecoverableVideoPreview from './RecoverableVideoPreview';
import { layoutConversationResults } from './CreationConversationResultLayout';

const videoEditors = { 智能超清: VideoUpscaleModal, 去字幕: VideoSubtitleModal, 选帧: VideoFrameModal, 剪辑: VideoTrimModal };

const statusText = {
  ready: '音频同步中', unknown: '结果待确认', materialization_failed: '结果保存失败', failed: '生成失败',
  cancelled: '已停止', deleted: '此结果已删除', partial: '部分生成失败',
};

const mediaLoadingColors = ['#FFFFFF99', '#00000080', '#2DC3E1'];

function ResultStatus({ status, card, onRecover }) {
  if (isGenerating(status)) {
    return <div role="status" aria-label="生成中" className="relative isolate flex size-full items-center justify-center overflow-hidden rounded-[16px] bg-surface-card">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 mix-blend-hard-light">
        <MeshGradient speed={2} scale={1.45} distortion={0.43} swirl={0.07} frame={113248142.79647724}
          colors={mediaLoadingColors} className="size-full" />
      </div>
      <LoadingAnimation width={88} />
    </div>;
  }
  const isFailure = ['failed', 'partial', 'materialization_failed'].includes(status);
  const message = isFailure
    ? resolvePublicErrorMessage({ model: true, code: card?.errorCode, message: card?.errorMessage, fallback: statusText[status] })
    : statusText[status];
  return <div role="status" className="flex h-full w-full items-center justify-center gap-[8px] bg-surface-card text-font-size-14 text-text-hint">
    {needsVideoCertification(card)
      ? <span className="min-w-0 px-[8px] whitespace-normal text-text-primary"><CertificationText /></span>
      : <span className={isFailure
        ? 'min-w-0 max-h-full overflow-y-auto px-[16px] text-center whitespace-pre-wrap [overflow-wrap:anywhere]'
        : 'min-w-0 truncate px-[8px]'} title={message}>{message}</span>}
    {onRecover && <Button variant="link" onClick={onRecover}>恢复</Button>}
  </div>;
}

// 打开时按本轮输入批量签名，关闭即取消。补查失败不影响已返回的参数和封面。
function VideoDetail({ card, common, turnId, resolveTurnReferences }) {
  const { references } = card;
  const generation = getAuthSessionGeneration();
  const [resolved, setResolved] = useState(null);
  useEffect(() => {
    if (!references.length) return;
    const controller = new AbortController();
    resolveTurnReferences({ turnId, references, purpose: 'detail', signal: controller.signal }).then(media => {
      if (!controller.signal.aborted && generation === getAuthSessionGeneration()) {
        setResolved({ generation, references, media });
      }
    }, error => {
      if (!controller.signal.aborted) console.warn('视频参考素材读取失败', error.code || error.name);
    });
    return () => controller.abort();
  }, [generation, references, turnId, resolveTurnReferences]);
  const media = resolved?.generation === generation && resolved.references === references ? resolved.media : null;
  return <CreationVideoDetailModal {...card} {...media} {...common} sourceAsset={card} originalVideoUrl={card.originalUrl} workbench />;
}

function ReadyResult({ card, destination, actions }) {
  const [hovered, setHovered] = useState(false);
  const [extracting, setExtracting] = useState(false);
  // 详情打开后保留当时的媒体地址，列表重签不能重置选帧、裁剪或音频区间。
  const [detail, setDetail] = useState(null);
  const model = useCreationModelName(detail ? card.modelRef : null, card.type);
  const [edit, setEdit] = useState(null);
  const call = name => () => actions[name](card, destination);
  const open = () => setDetail(card);
  const close = () => setDetail(null);
  const reference = file => actions.reference(card, destination, file);
  const history = Boolean(card.historyId);
  const editable = history && Boolean(card.assetId);
  const submit = options => actions.edit(detail || edit?.card || card, destination, options);
  const imageSave = { workbench: true, submitEdit: ({ options }) => submit(options) };
  const common = {
    onClose: close, model, showEditActions: editable, showSaveToAsset: history, showDownload: history, showDelete: history,
    onSaveToAsset: call('saveToAsset'), onDownload: call('download'), onDelete: call('delete'),
    deleteDescription: '删除后移入回收站，确定删除这个结果吗？',
  };
  const download = history && <CreationCardActionButton integrated tooltip="下载" icon={<Download size={16} />} onClick={common.onDownload} />;
  if (card.type === 'audio') return <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
    <CreationAudioResultCard compactAudio {...card} status="done" playbackKey={card.id} overlayActions
      actions={editable ? undefined : history && <CreationCardToolbar visible={hovered} compactAudio>{download}</CreationCardToolbar>}
      onTrim={submit} onSpeed={submit} onDownload={common.onDownload}
      showSaveToAsset={history} onSaveToAsset={common.onSaveToAsset} onCardClick={open} />
    {detail && createPortal(<CreationAudioDetailModal {...detail} {...common} onTrim={submit} onSpeed={submit} />, document.body)}
  </div>;

  const video = card.type === 'video';
  const editLabels = video ? Object.keys(videoEditors) : ['局部重绘', '消除笔', '智能超清', '扩图', '裁剪', '翻转'];
  const EditIcon = video ? VideoEditIcon : ImageEditIcon;
  const VideoEditor = video && edit && videoEditors[edit.mode];
  const extract = async () => {
    setExtracting(true);
    try { await actions.firstFrame(card, destination); }
    finally { setExtracting(false); }
  };
  return <>
    <div className="relative h-full w-full cursor-pointer overflow-hidden bg-[#272727] hover:bg-[#343434]"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onClick={open}>
      {video ? <RecoverableVideoPreview src={card.videoUrl} poster={card.posterUrl} hovered={hovered && !edit} objectFit="contain" />
        : <AsyncImagePreview visual plain src={card.imageUrl} alt="" imageStyle={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
      {hovered && history && <button type="button" aria-label="保存到资产" onClick={event => { event.stopPropagation(); common.onSaveToAsset(); }}
        className="absolute right-[8px] top-[8px] flex h-[32px] cursor-pointer items-center gap-[8px] rounded-[6px] border-0 bg-black/60 px-[10px] text-[12px] text-white/80 hover:bg-black/80 hover:text-white">
        <CreationSaveAssetIcon />保存到资产
      </button>}
      <CreationCardToolbar visible={hovered}>
        {!(video && card.operation) && <CreationCardActionButton integrated tooltip="重新编辑" icon={<CreationReEditIcon />} onClick={call('reedit')} />}
        {video ? <CreationCardActionButton integrated tooltip="尾帧用作首帧参考" icon={<Film size={16} />} onClick={extract} disabled={extracting} />
          : card.assetId && <CreationCardActionButton integrated tooltip="用作参考图" icon={<ImagePlus size={16} />} onClick={() => reference()} />}
        {editable && editLabels.map(label => <CreationCardActionButton key={label} integrated
          tooltip={label} icon={<EditIcon label={label} size={16} />} onClick={() => setEdit({ mode: label, card })} />)}
        {download}
      </CreationCardToolbar>
    </div>
    {detail && (video ? createPortal(<VideoEditSubmissionContext.Provider value={{ workbench: true, submit }}>
      <VideoDetail card={detail} common={common} turnId={destination.turnId}
      resolveTurnReferences={actions.resolveTurnReferences} />
    </VideoEditSubmissionContext.Provider>, document.body)
      : <ImageDetailModal visualMedia card={{ ...detail, model }} {...common} onCreateImage={imageSave} />)}
    {VideoEditor && createPortal(<VideoEditSubmissionContext.Provider value={{ workbench: true, submit }}>
      <VideoEditor videoUrl={edit.card.videoUrl} posterUrl={edit.card.posterUrl} sourceAsset={edit.card}
        originalVideoUrl={edit.card.originalUrl || edit.card.videoUrl} serverExport onClose={() => setEdit(null)} />
    </VideoEditSubmissionContext.Provider>, document.body)}
    {!video && edit && <LocalImageEditor mode={edit.mode} card={edit.card} onSave={imageSave} onClose={() => setEdit(null)} />}
  </>;
}

export default function CreationConversationResults({ turn, actions }) {
  const containerRef = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(320);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);
  const [mediaRatios, setMediaRatios] = useState({});
  const { cards, input } = turn;
  const captureDimensions = event => {
    const media = event.target;
    const width = media.naturalWidth || media.videoWidth;
    const height = media.naturalHeight || media.videoHeight;
    const slot = media.closest('[data-result-slot]')?.dataset.resultSlot;
    if (!width || !height || !slot) return;
    const value = width + ':' + height;
    setMediaRatios(old => old[slot] === value ? old : { ...old, [slot]: value });
  };
  const ratios = cards.map(card => card.type === 'audio' ? '16:9'
    : card.width && card.height ? card.width + ':' + card.height : mediaRatios[card.index] || input.ratio || '1:1');
  const sizes = layoutConversationResults(availableWidth, ratios, cards.map(card => card.type));
  const rows = [];
  cards.forEach((slot, index) => {
    const destination = { sessionId: turn.sessionId, turnId: turn.id, outputId: slot.id, slotIndex: slot.index };
    const { width, height, row } = sizes[index];
    const status = turn.state === 'unknown' && isGenerating(slot.status) ? 'unknown' : slot.status;
    const recover = status === 'materialization_failed' && slot.recoverable ? () => actions.recover(slot, destination) : undefined;
    const errorSource = needsVideoCertification(turn) && !slot.errorMessage ? turn : slot.errorMessage || slot.errorCode ? slot : turn;
    (rows[row] ||= []).push(<div key={slot.id} data-result-slot={slot.index} style={{ width, height, flexShrink: 0 }}>
      {(status === 'ready' && !awaitingAudioHistory(slot)) || status === 'completed'
        ? <ReadyResult card={{ ...input, ...slot, taskId: turn.taskKind === 'compute.media' ? undefined : turn.taskId, createdAt: turn.createdAt }} actions={actions} destination={destination} />
        : <ResultStatus status={status} card={errorSource} onRecover={recover} />}
    </div>);
  });
  return <div ref={containerRef} aria-label="本轮生成结果" onLoadCapture={captureDimensions} onLoadedMetadataCapture={captureDimensions} className="flex w-full flex-col gap-[4px]">
    {(!cards.length || (turn.state === 'unknown' && !cards.some(card => card.status === 'unknown' || isGenerating(card.status))))
      && <ResultStatus status={turn.state} card={turn} />}
    {rows.map((row, index) => <div key={index} className="flex items-start gap-[4px]">{row}</div>)}
  </div>;
}
import { CertificationText } from '../feedback/GlobalToast';
import { needsVideoCertification } from '../../utils/videoCertification.js';
