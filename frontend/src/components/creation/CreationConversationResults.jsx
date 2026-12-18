import { useRef as useEditRef, useEffect as useEditEffect } from 'react';
import { imagePreview } from '../assets/AssetImageTurn.js';
import { creationConversationTransport as editTransport } from '../../api/CreationConversationHttp.js';
import { getAuthSessionGeneration as editGeneration } from '../../api/request.js';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MeshGradient } from '@paper-design/shaders-react';
import { createPortal } from 'react-dom';
import { Download, Film, ImagePlus } from 'lucide-react';
import { awaitingAudioHistory, isGenerating } from '../../api/CreationConversationAdapter';
import { getAuthSessionGeneration } from '../../api/request';
import { useCreationModelName } from '../../hooks/useCreationModelName';
import { downloadBlob } from '../../utils/downloadBlob';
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

const statusText = {
  ready: '音频同步中', unknown: '结果待确认', materialization_failed: '结果保存失败', failed: '生成失败',
  cancelled: '已停止', deleted: '此结果已删除', partial: '部分生成失败',
};

const isVisualResult = type => type === 'image' || type === 'video';
const mediaLoadingColors = ['#FFFFFF99', '#00000080', '#2DC3E1'];

function ResultStatus({ status, onRecover, type }) {
  if (isVisualResult(type) && isGenerating(status)) {
    return <div role="status" aria-label={type === 'video' ? '视频生成中' : '图片生成中'} className="relative isolate flex size-full items-center justify-center overflow-hidden rounded-[16px] bg-surface-card">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10 mix-blend-hard-light">
        <MeshGradient speed={2} scale={1.45} distortion={0.43} swirl={0.07} frame={113248142.79647724}
          colors={mediaLoadingColors} className="size-full" />
      </div>
      <LoadingAnimation width={88} />
    </div>;
  }
  return <div role="status" className="flex h-full w-full items-center justify-center gap-[8px] bg-surface-card text-font-size-14 text-text-hint">
    {isGenerating(status) ? <LoadingAnimation width={88} /> : statusText[status]}
    {onRecover && <Button variant="link" onClick={onRecover}>恢复</Button>}
  </div>;
}

/** 本地图片由编辑器交回 File，仅用于下载或填入输入框。 */
function LocalPreview({ file, url, onClose, onReference }) {
  return <ImageDetailModal visualMedia card={{ imageUrl: url }} onClose={onClose} showEditActions={false}
    detailActions={<div className="flex items-center justify-between px-[20px] py-[12px]">
      <Button variant="secondary" onClick={() => { onReference(file); onClose(); }}>用作参考图</Button>
      <Button variant="link" onClick={() => downloadBlob(file, file.name)}>下载</Button>
    </div>} />;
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
  return <CreationVideoDetailModal {...card} {...media} {...common} originalVideoUrl={card.originalUrl} />;
}

function ReadyResult({ card, destination, actions }) {
  const [hovered, setHovered] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [detail, setDetail] = useState(false);
  const model = useCreationModelName(detail ? card.modelRef : null, card.type);
  const [edit, setEdit] = useState(null);
  const [local, setLocal] = useState(null);
  useEffect(() => () => { if (local) URL.revokeObjectURL(local.url); }, [local]);
  const call = name => () => actions[name](card, destination);
  const open = () => setDetail(true);
  const close = () => setDetail(false);
  const reference = file => actions.reference(card, destination, file);
  const editScope = useEditRef(0);
  useEditEffect(() => () => { editScope.current++; }, [card.id, edit]);
  const history = Boolean(card.historyId);
  const common = {
    onClose: close, model, showEditActions: false, showSaveToAsset: history, showDownload: history, showDelete: history,
    onSaveToAsset: call('saveToAsset'), onDownload: call('download'), onDelete: call('delete'),
    deleteDescription: '删除后移入回收站，确定删除这个结果吗？',
  };
  const download = history && <CreationCardActionButton integrated tooltip="下载" icon={<Download size={16} />} onClick={common.onDownload} />;
  if (card.type === 'audio') return <div onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
    <CreationAudioResultCard compactAudio {...card} status="done" playbackKey={card.id} overlayActions
      actions={history && <CreationCardToolbar visible={hovered} compactAudio>{download}</CreationCardToolbar>}
      showSaveToAsset={history} onSaveToAsset={common.onSaveToAsset} onCardClick={open} />
    {detail && createPortal(<CreationAudioDetailModal {...card} {...common} />, document.body)}
  </div>;

  const video = card.type === 'video';
  const imageEdits = [
    ...(card.assetId ? ['智能超清', '扩图'] : []), '裁剪', '翻转',
  ];
  const extract = async () => {
    setExtracting(true);
    try { await actions.firstFrame(card, destination); }
    finally { setExtracting(false); }
  };
  const submitEdit = async ({ options }) => {
    if (options.file) {
      setLocal({ file: options.file, url: URL.createObjectURL(options.file) });
      return options.file;
    }
    const scope = editScope.current;
    const generation = editGeneration();
    const turn = await actions.editImage(card, destination, options);
    return imagePreview(editTransport, { turn, session: { id: destination.sessionId } },
      () => scope === editScope.current && generation === editGeneration());
  };
  return <>
    <div className="relative h-full w-full cursor-pointer overflow-hidden bg-[#272727] hover:bg-[#343434]"
      onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onClick={open}>
      {video ? <RecoverableVideoPreview src={card.videoUrl} poster={card.posterUrl} hovered={hovered} objectFit="contain" />
        : <AsyncImagePreview visual plain src={card.imageUrl} alt="" imageStyle={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
      {hovered && history && <button type="button" aria-label="保存到资产" onClick={event => { event.stopPropagation(); common.onSaveToAsset(); }}
        className="absolute right-[8px] top-[8px] flex h-[32px] cursor-pointer items-center gap-[8px] rounded-[6px] border-0 bg-black/60 px-[10px] text-[12px] text-white/80 hover:bg-black/80 hover:text-white">
        <CreationSaveAssetIcon />保存到资产
      </button>}
      <CreationCardToolbar visible={hovered}>
        <CreationCardActionButton integrated tooltip="重新编辑" icon={<CreationReEditIcon />} onClick={call('reedit')} />
        {video ? <CreationCardActionButton integrated tooltip="尾帧用作首帧参考" icon={<Film size={16} />} onClick={extract} disabled={extracting} />
          : card.assetId && <CreationCardActionButton integrated tooltip="用作参考图" icon={<ImagePlus size={16} />} onClick={() => reference()} />}
        {!video && imageEdits.map(label => <CreationCardActionButton key={label} integrated
          tooltip={label} icon={<ImageEditIcon label={label} size={16} />} onClick={() => setEdit(label)} />)}
        {download}
      </CreationCardToolbar>
    </div>
    {detail && (video ? createPortal(<VideoDetail card={card} common={common} turnId={destination.turnId}
      resolveTurnReferences={actions.resolveTurnReferences} />, document.body)
      : <ImageDetailModal visualMedia card={{ ...card, model }} {...common} />)}
    {edit && <LocalImageEditor mode={edit} card={{ ...card, imageUrl: card.originalUrl || card.imageUrl }}
      onSave={{ submitEdit }} onClose={() => setEdit(null)} />}
    {local && <LocalPreview {...local} onReference={reference} onClose={() => setLocal(null)} />}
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
    const destination = { sessionId: turn.sessionId, turnId: turn.id, outputId: slot.id, slotIndex: index };
    const { width, height, row } = sizes[index];
    const status = turn.state === 'unknown' && isGenerating(slot.status) ? 'unknown' : slot.status;
    const recover = status === 'materialization_failed' && slot.recoverable ? () => actions.recover(slot, destination) : undefined;
    (rows[row] ||= []).push(<div key={slot.id} data-result-slot={slot.index} style={{ width, height, flexShrink: 0 }}
      className={isVisualResult(slot.type) && (status === 'ready' || status === 'completed') ? 'overflow-hidden rounded-[16px]' : undefined}>
      {(status === 'ready' && !awaitingAudioHistory(slot)) || status === 'completed'
        ? <ReadyResult card={{ ...input, ...slot, taskId: turn.taskId, createdAt: turn.createdAt }} actions={actions} destination={destination} />
        : <ResultStatus type={slot.type} status={status} onRecover={recover} />}
    </div>);
  });
  return <div ref={containerRef} aria-label="本轮生成结果" onLoadCapture={captureDimensions} onLoadedMetadataCapture={captureDimensions} className="flex w-full flex-col gap-[4px]">
    {(!cards.length || (turn.state === 'unknown' && !cards.some(card => card.status === 'unknown' || isGenerating(card.status))))
      && <ResultStatus status={turn.state} />}
    {rows.map((row, index) => <div key={index} className="flex items-start gap-[4px]">{row}</div>)}
  </div>;
}
