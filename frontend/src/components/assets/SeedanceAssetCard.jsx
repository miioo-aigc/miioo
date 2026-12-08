/**
 * Seedance 素材卡片。
 * 统一资产库文件夹详情页和资产选择弹窗的媒体展示；选择逻辑由调用方传入。
 */

import { memo, useEffect, useState } from 'react';
import { normalizeImageUrl } from '../../utils/imageUrl';
import { createVideoFirstFrame } from './SeedanceUploadValidation';
import DotsLoading from '../DotsLoading';
import AsyncImagePreview from '../AsyncImagePreview';
import AssetLibraryPlayer from './AssetLibraryPlayer';
import AssetMediaCardShell from './AssetMediaCardShell';
import { DeleteIcon, Tooltip } from '../ui';

import { Download } from 'lucide-react';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

function getReviewState(asset) {
  const status = String(asset?.status || '').trim().toLowerCase();
  if (['active', 'approved', 'success', 'succeeded', 'completed', 'complete', 'ready', 'done'].includes(status)) return 'approved';
  if (['failed', 'rejected', 'reject', 'invalid', 'expired', 'revoked', 'error'].includes(status)) return 'rejected';
  return 'pending';
}

function getAssetType(asset) {
  const type = String(asset?.asset_type || asset?.assetType || asset?.type || 'image').toLowerCase();
  return type.startsWith('video/') ? 'video' : type;
}

function cleanMediaUrl(value) {
  if (!value || typeof value !== 'string') return null;
  const trimmed = value.trim();
  const markdownMatch = trimmed.match(/^\[[^\]]*\]\(\s*(https?:\/\/[^)\s]+)\s*\)$/i);
  const url = markdownMatch ? markdownMatch[1] : trimmed;
  if (!/^https?:\/\//i.test(url) && !/^blob:/i.test(url) && !/^data:/i.test(url) && !url.startsWith('/')) return null;
  // 部分接口日志/序列化结果会把 URL 中的符号保留成转义形式，交给浏览器前先还原。
  return url.replace(/\\&/g, '&').replace(/\\_/g, '_');
}

function getImageUrls(asset) {
  const assetType = getAssetType(asset);
  const candidates = assetType === 'video' ? [
    asset?.posterUrl,
    asset?.poster_url,
    asset?.thumbnailUrl,
    asset?.thumbnail_url,
    asset?.coverUrl,
    asset?.cover_url,
    asset?.firstFrameUrl,
    asset?.first_frame_url,
    asset?.image_url,
    asset?.imageUrl,
  ] : [
    asset?.url,
    asset?.preview_url,
    asset?.previewUrl,
    asset?.source_url,
    asset?.sourceUrl,
    asset?.file_url,
    asset?.fileUrl,
  ];
  return candidates.map(cleanMediaUrl).filter(Boolean).filter((url, index, list) => list.indexOf(url) === index);
}

function getVideoUrls(asset) {
  return [
    asset?.url,
    asset?.video_url,
    asset?.videoUrl,
    asset?.fullUrl,
    asset?.source_url,
    asset?.sourceUrl,
    asset?.file_url,
    asset?.fileUrl,
  ].map(cleanMediaUrl).filter(Boolean).filter((url, index, list) => list.indexOf(url) === index);
}

/*
 * preview_url 可能是短时签名地址，失败时必须继续尝试 source_url，
 * 否则一个失效的预览地址会把整个素材永久显示成黑卡片。
 */
function getFallbackUrl(urls, failedUrls) {
  return urls.find((url) => !failedUrls.has(url)) || null;
}

const SeedanceAssetCard = memo(function SeedanceAssetCard({
  asset,
  onPreview,
  onDownload,
  onDelete,
  onReauthenticate,
  onClick,
  onToggleSelect,
  selected = false,
  disabled = false,
  showActions = true,
  showSelection = false,
  width = '242px',
  height = '160px',
  aspectRatio,
  lazyVideoPreview = false,
}) {
  const [generatedPoster, setGeneratedPoster] = useState(null);
  const [failedMediaUrls, setFailedMediaUrls] = useState(() => new Set());
  const assetType = getAssetType(asset);
  const isVideo = assetType === 'video';
  const isAudio = assetType === 'audio';
  const imageUrls = getImageUrls(asset);
  const videoUrls = isVideo ? getVideoUrls(asset) : [];
  const imageUrl = getFallbackUrl(imageUrls, failedMediaUrls);
  const videoUrl = getFallbackUrl(videoUrls, failedMediaUrls) || videoUrls.at(-1);
  const normalizedImageUrl = imageUrl ? normalizeImageUrl(imageUrl) : null;
  const normalizedVideoUrl = videoUrl ? normalizeImageUrl(videoUrl) : null;
  const posterUrl = generatedPoster || normalizedImageUrl;
  const reviewState = getReviewState(asset);
  const isUploading = asset.uploadState === 'uploading';

  useEffect(() => {
    if (lazyVideoPreview || !isVideo || imageUrl || !videoUrl || asset.localFile) return undefined;
    let cancelled = false;
    fetch(normalizedVideoUrl, { mode: 'cors' })
      .then((response) => response.blob())
      .then((blob) => createVideoFirstFrame(new File([blob], asset.name || 'video.mp4', { type: blob.type || 'video/mp4' })))
      .then((poster) => { if (!cancelled) setGeneratedPoster(poster); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [asset.localFile, asset.name, imageUrl, isVideo, normalizedVideoUrl, videoUrl, lazyVideoPreview]);

  const handleClick = () => {
    if (!disabled) (onClick || onPreview)?.(asset);
  };

  return (
    <AssetMediaCardShell
      itemLabel={asset.name || '媒体素材'}
      selected={selected}
      onActivate={!disabled && (onClick || onPreview || showSelection) ? handleClick : undefined}
      onToggleSelect={showSelection && !disabled ? () => (onToggleSelect || handleClick)(asset) : undefined}
      activateLabel={showSelection ? `${selected ? '取消选择' : '选择'}${asset.name || '媒体素材'}` : `查看${asset.name || '媒体素材'}`}
      ariaPressed={showSelection ? selected : undefined}
      width={width}
      height={height}
      aspectRatio={aspectRatio}
      style={{
        maxWidth: '100%',
        flex: width === '100%' ? '1 1 auto' : `0 0 ${width}`,
        minWidth: 0,
        boxSizing: 'border-box',
        background: '#1A1A1A',
        opacity: disabled ? 0.6 : 1,
      }}
      renderOverlay={({ hovered }) => showActions && hovered ? (
        <div className="absolute bottom-[8px] right-[8px] z-[3] flex justify-end gap-[8px]" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
          {[{ label: "下载", callback: onDownload, icon: <Download size={16} /> }, { label: "删除", callback: onDelete, icon: <DeleteIcon size={16} color="currentColor" />, danger: true }].filter(action => action.callback).map(action => <Tooltip key={action.label} label={action.label}><button type="button" aria-label={action.label} disabled={disabled || isUploading} onClick={() => action.callback(asset)} className={"flex h-[32px] w-[32px] cursor-pointer items-center justify-center rounded-[6px] border-0 bg-black/50 p-0 text-white/80 transition-colors hover:bg-black/70 disabled:cursor-not-allowed disabled:opacity-50 " + (action.danger ? "hover:text-red-300" : "hover:text-white")}>{action.icon}</button></Tooltip>)}
        </div>
      ) : null}
    >
      {({ hovered }) => (
        <>
      {isVideo && normalizedVideoUrl && (!lazyVideoPreview || hovered) ? (
        <AssetLibraryPlayer src={normalizedVideoUrl} poster={posterUrl || undefined} label={asset.name || '视频素材'} muted hovered={hovered} controls={false} objectFit="cover"
          onError={() => setFailedMediaUrls(current => current.has(videoUrl) ? current : new Set([...current, videoUrl]))} />
      ) : isAudio ? (
        <AssetLibraryPlayer type="audio" src={normalizeImageUrl(asset.source_url || asset.preview_url)} label={asset.name || '音频素材'} />
      ) : normalizedImageUrl ? (
        <AsyncImagePreview
          visual
          plain
          src={normalizedImageUrl}
          fallbackSrc={imageUrls.length > 1 ? normalizeImageUrl(imageUrls.at(-1)) : undefined}
          alt={asset.name || '图片素材'}
          imageStyle={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
        />
      ) : lazyVideoPreview && isVideo ? <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">视频</div> : lazyVideoPreview ? <div className="flex h-full items-center justify-center text-[14px] text-text-secondary">预览暂不可用</div> : null}

      {isUploading || reviewState !== 'approved' ? (
        <div style={{ position: 'absolute', inset: 0, zIndex: 2, display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#00000099', pointerEvents: 'none' }}>
          {isUploading ? <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}><DotsLoading size={4} color="#2DC3E1" gap={3} /><span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>上传中，请勿离开</span></div> : reviewState === 'rejected' ? <div style={{ pointerEvents: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}><span style={{ fontFamily: FONT, fontSize: '14px', color: '#FFFFFF' }}>{['expired', 'revoked', 'invalid'].includes(String(asset?.status || '').toLowerCase()) ? '认证已失效' : '审核未通过'}</span>{onReauthenticate && <button type="button" onClick={(event) => { event.stopPropagation(); onReauthenticate(asset); }} className="bg-black/50 transition-colors hover:bg-black/70" style={{ border: 0, borderRadius: '6px', color: '#FFFFFF', padding: '5px 10px', cursor: 'pointer' }}>重新认证</button>}</div> : <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}><DotsLoading size={4} color="#2DC3E1" gap={3} /><span style={{ fontFamily: FONT, fontSize: '14px', lineHeight: '18px', color: '#FFFFFF' }}>认证中</span></div>}
        </div>
      ) : null}

        </>
      )}
    </AssetMediaCardShell>
  );
});

export default SeedanceAssetCard;
