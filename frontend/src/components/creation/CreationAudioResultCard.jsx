/**
 * @file CreationAudioResultCard.jsx
 * @structure-index
 * 2026-12-17 播放和重载前由业务入口核对过期签名，暂停按播放身份处理，切换音频时停止播放。
 * 2026-12-04：卡片与详情接入整段音频变速弹窗。
 * 2026-11-02：资产库可关闭左侧选择框的内容留白，仅移动选择框。
 * 2026-11-02：画布资产复用展示与播放，支持管理操作插槽及隐藏收藏和内置选择框。
 * 2026-10-26：音频播放等待不显示像素加载与占位；失败刷新及继续播放保留图标。
 * 2026-10-23 媒体等待、失败及一次联网重载；恢复后点击播放。
 *
 * ─── 状态层 ─────────────────────────────────────────────────────
 *   hovered / playing                 悬停和共享播放状态
 *   playback                                                     共享播放器状态与当前归属
 *
 * ─── 展示层 ────────────────────────────────────────────────────
 *   CreationAudioResultCard                                      配音结果卡、真实波形、批量选择和统一工具栏
 *   CreationCardActionButton                                    下载/删除悬浮操作及提示
 *
 * ─── 副作用 ────────────────────────────────────────────────────
 *   共享播放器                                                     卡片间单例播放和状态同步
 *
 * ─── 依赖边界 ──────────────────────────────────────────────────
 *   只通过 props 接收配音数据和下载/删除/批量选择回调；不读取 CreationPage 闭包变量
 *
 * ─── 更新记录 ──────────────────────────────────────────────────
 *   2026-12-03  支持可选描边，仅项目总览开启；默认保持其他入口视觉不变
 *   2026-07-16  从 CreationPage.jsx 抽离配音结果卡；页面通过显式 props 注入业务回调
 *   2026-07-16  复用 utils/creationFilename.js；下载副作用仍保留在结果卡
 *   2026-08-07  配音结果卡统一使用 16:9 尺寸，并在左上角展示提示词前 10 个字
 *                 卡片尺寸由 CreationResultState 的 240px 最小列宽网格控制，宽度随结果容器适配
 *   2026-08-10  配音卡内部改为提示词顶部、播放控制底部的样式；播放结束自动恢复三角形
 *   2026-08-10  恢复播放时波形动画，悬停操作按钮与播放按钮垂直对齐
 *   2026-08-14  新增右上角悬停收藏按钮，与图片/视频卡片位置和交互统一
 *   2026-08-17  下载统一透传页面正式下载回调，结果卡不再回退短时媒体链接
 *   2026-08-20  支持资产选择模式在左上角展示复选框，并保持播放按钮独立交互
 *   2026-08-20  资产选择模式复用组件系统 Checkbox，移除卡片内手写复选框样式
 *   2026-08-21  创作历史配音台词复用提示词预览，展示停顿、语气词和情绪高亮
 *   2026-08-25  创作历史占位卡复用 LoadingAnimation，宽度 88px、高度按比例自适应
 *   2026-08-31  配音结果卡接入共享播放器，保证同时只播放一段音频
 *   2026-09-04  收藏和删除图标统一复用 ui 公共组件
 *   2026-11-17  画布资产音频卡由卡片本体承接拖动，避免内部命中区域不一致
 */
import CreationAudioPlayButton from './CreationAudioPlayButton';
import CreationAudioSpeedModal from './CreationAudioSpeedModal';
import CreationAudioTrimModal from './CreationAudioTrimModal';

import { useEffect, useRef, useState } from 'react';
import MediaLoadStatus from '../feedback/MediaLoadStatus';
import Checkbox from '../Checkbox';
import CreationAudioEditIcon from './CreationAudioEditIcon';
import CreationCardToolbar from './CreationCardToolbar';
import { showGlobalToast } from '../../stores/toastStore';
import LoadingAnimation from '../LoadingAnimation';
import CreationCardActionButton from './CreationCardActionButton';
import CreationAudioTrack from './CreationAudioTrack';
import { renderDubbingPrompt } from './CreationDubbingPromptPreview';

import {
  getVoicePreviewState,
  pauseVoicePreview,
  retryVoicePreview,
  stopVoicePreview,
  subscribeVoicePreviewState,
  toggleVoicePreview,
} from '../../utils/voicePreviewPlayer';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";


export default function CreationAudioResultCard({
  assetCaption,
  compactAudio = false,
  id = '',
  audioId = '',
  playbackKey = '',
  status,
  audioUrl,
  resolveAudioUrl,
  prompt,
  onDownload,
  onTrim,
  onSpeed,
  onSaveToAsset,
  showSaveToAsset = true,
  onCardClick,
  batchMode = false,
  isSelected = false,
  showSelectionOutline = true,
  onToggleSelect,
  selectionDisabled = false,
  selectionCheckboxPosition = 'right',
  reserveSelectionSpace = true,
  showSelection = true,
  actions,
  actionsWidth = 56,
  height,
  aspectRatio = '16/9',
  overlayActions = false,
  retainUnavailableLayout = false,
  bordered = false,
  cardDraggable = false,
  onCardDragStart,
}) {
  const [hovered, setHovered] = useState(false);
  const [trimOpen, setTrimOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [playback, setPlayback] = useState(() => getVoicePreviewState());
  const suppressCardDrag = useRef(false);
  const isDone = status === 'done' && audioUrl;
  const showAudioLayout = isDone || (retainUnavailableLayout && status === 'done');
  const classic = compactAudio || assetCaption != null;
  const caption = assetCaption || prompt || '';
  const audioKey = String(playbackKey || audioId || id || `${audioUrl}:${prompt || ''}`);
  const media = playback.key === audioKey ? playback : { status: 'idle' };
  const playing = media.status === 'playing';


  useEffect(() => subscribeVoicePreviewState(setPlayback), []);

  const playbackSource = resolveAudioUrl ? audioKey : audioUrl;
  useEffect(() => () => stopVoicePreview(audioKey), [audioKey, playbackSource]);

  async function handlePlayClick(event, preloadOnly = false) {
    event.stopPropagation();
    if (!isDone) return;
    // 签名变化不应让一次暂停重新开始播放。
    if (resolveAudioUrl && !preloadOnly && pauseVoicePreview(audioKey)) return;
    const url = resolveAudioUrl ? await resolveAudioUrl() : audioUrl;
    if (!url) return;
    try {
      await toggleVoicePreview({ key: audioKey, url, preloadOnly });
    } catch (error) {
      if (error.name !== 'AbortError' && getVoicePreviewState().status !== 'error') {
        showGlobalToast('音频播放失败', 'error');
      }
    }
  }

  function handleCardDragStart(event) {
    if (suppressCardDrag.current) {
      event.preventDefault();
      return;
    }
    onCardDragStart?.(event);
  }

  return (
    <>
      {speedOpen && <CreationAudioSpeedModal onSave={onSpeed} url={audioUrl} onClose={() => setSpeedOpen(false)} />}
      {trimOpen && <CreationAudioTrimModal onSave={onTrim} url={audioUrl} onClose={() => setTrimOpen(false)} />}
      <div
        data-canvas-audio-drag-handle={cardDraggable ? 'true' : undefined}
        draggable={cardDraggable || undefined}
        onDragStart={cardDraggable ? handleCardDragStart : undefined}
        onPointerDownCapture={cardDraggable ? (event) => {
          suppressCardDrag.current = Boolean(event.target.closest?.('button, a, input, textarea, select, [data-canvas-card-no-drag="true"]'));
        } : undefined}
        style={{ width: '100%', height, aspectRatio: height ? undefined : aspectRatio, borderRadius: '8px', border: bordered ? '1px solid #FFFFFF14' : undefined, boxSizing: 'border-box', overflow: 'hidden', background: classic ? '#1A1A1A' : showAudioLayout ? 'radial-gradient(ellipse at 75% 20%, rgba(45,195,225,0.18), transparent 65%), linear-gradient(135deg, #18242c, #15191f 65%, #1b202d)' : '#1A1A1A', boxShadow: showAudioLayout && !classic ? 'inset 0 0 0 1px rgba(103,211,229,0.12)' : 'none', transition: 'background-color 0.15s', position: 'relative', cursor: isDone && !selectionDisabled ? 'pointer' : 'default', outline: isSelected && showSelectionOutline ? '2px solid #2DC3E1' : 'none', outlineOffset: '-2px', opacity: selectionDisabled ? 0.6 : 1, userSelect: 'none', WebkitUserSelect: 'none' }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => {
          if (batchMode && showAudioLayout && !selectionDisabled) onToggleSelect?.();
          if (!batchMode && isDone) onCardClick?.();
        }}
      >
        {status === 'loading' ? (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <LoadingAnimation width={88} />
          </div>
        ) : showAudioLayout ? (
          <div style={classic ? { position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', gap: '8px', padding: '14px 14px 12px', backgroundColor: hovered ? '#272727' : '#1D1D1D', transition: 'background-color 0.15s' } : { width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'flex-start', gap: '12px', padding: batchMode && selectionCheckboxPosition === 'left' && reserveSelectionSpace ? '36px 16px 16px' : '16px', boxSizing: 'border-box' }}>
            {classic && (
              <div className="min-h-0 flex-1 overflow-hidden break-words text-[14px] leading-[20px] text-white/70" style={{ fontFamily: FONT, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
                {compactAudio && typeof caption === 'string' ? renderDubbingPrompt(caption, true) : caption}
              </div>
            )}
            <MediaLoadStatus visual showLoading={false} {...media} overlay={false} onPause={handlePlayClick} onRetry={resolveAudioUrl ? event => handlePlayClick(event, true) : () => retryVoicePreview(audioKey)} onPlay={handlePlayClick} />
            {!isDone && <span style={{ fontSize: '12px', color: '#FFFFFF66' }}>音频暂不可播放</span>}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', height: classic ? '32px' : '56px', overflow: classic ? 'hidden' : undefined, paddingRight: actions && !overlayActions && !batchMode ? `${actionsWidth}px` : 0, boxSizing: 'border-box', flexShrink: 0 }}>
              <CreationAudioPlayButton playing={playing} disabled={!isDone} onClick={handlePlayClick} />
              {isDone && <CreationAudioTrack compact={classic} key={audioUrl} url={audioUrl} playing={playing} playbackKey={audioKey} />}
            </div>
          </div>
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ color: '#FFFFFF99', fontSize: '12px', fontFamily: FONT }}>生成失败</span>
          </div>
        )}

        {showSaveToAsset && hovered && isDone && !batchMode && <button type="button" aria-label="保存到资产" onClick={(event) => {
          event.stopPropagation();
          if (onSaveToAsset) onSaveToAsset();
          else showGlobalToast('保存到资产接口尚未接入', 'info');
        }} className="absolute right-[8px] top-[8px] flex h-[32px] cursor-pointer items-center gap-[8px] rounded-[6px] border-0 bg-black/60 px-[10px] text-[12px] text-white/80 hover:bg-black/80 hover:text-white">
          <svg aria-hidden="true" viewBox="0 0 18 18" width="16" height="16" xmlns="http://www.w3.org/2000/svg">
  <path transform="matrix(1 0 0 1 1 2)" d="M0.000 2.000C0.000 2.000 0.000 12.000 0.000 12.000C0.000 12.530 0.211 13.039 0.586 13.414C0.961 13.789 1.470 14.000 2.000 14.000C2.000 14.000 14.000 14.000 14.000 14.000C15.105 14.000 16.000 13.105 16.000 12.000C16.000 12.000 16.000 5.289 16.000 5.289C16.000 4.202 15.131 3.314 14.044 3.290C14.044 3.290 9.734 3.194 9.734 3.194C8.978 3.177 8.295 2.735 7.971 2.051C7.971 2.051 7.542 1.144 7.542 1.144C7.211 0.445 6.507 0.000 5.734 0.000C5.734 0.000 2.000 0.000 2.000 0.000C1.470 -0.000 0.961 0.211 0.586 0.586C0.211 0.961 0.000 1.470 0.000 2.000Z" vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
  <path transform="matrix(1 0 0 1 5.375 10.625)" d="M0.000 0.000C0.000 0.000 7.250 0.000 7.250 0.000" vectorEffect="non-scaling-stroke" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
</svg>
          保存到资产
        </button>}

        {showSelection && batchMode && showAudioLayout && (
          <div style={{ position: 'absolute', top: '8px', [selectionCheckboxPosition === 'left' ? 'left' : 'right']: '8px', zIndex: 1 }}>
            <Checkbox checked={isSelected} hovered={hovered} disabled={selectionDisabled} />
          </div>
        )}


        {actions !== undefined ? (!batchMode && actions) : isDone && !batchMode && <CreationCardToolbar visible={hovered} compactAudio={classic}>
          {['截取', '变速'].map((label) => <CreationCardActionButton key={label} integrated tooltip={label} icon={<CreationAudioEditIcon label={label} />} onClick={() => { if (label === '截取') { stopVoicePreview(); setTrimOpen(true); } else { stopVoicePreview(); setSpeedOpen(true); } }} />)}
          <CreationCardActionButton integrated tooltip="下载" onClick={onDownload} icon={<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v9M4 7l4 4 4-4M4 14h8" /></svg>} />
        </CreationCardToolbar>}

      </div>


    </>
  );
}
