/**
 * @file CreationAudioResultCard.jsx
 * @structure-index
 * 2026-11-02：资产库可关闭左侧选择框的内容留白，仅移动选择框。
 * 2026-11-02：画布资产复用展示与播放，支持管理操作插槽及隐藏收藏和内置选择框。
 * 2026-10-26：音频播放等待不显示像素加载与占位；失败刷新及继续播放保留图标。
 * 2026-10-23 媒体等待、失败及一次联网重载；恢复后点击播放。
 *
 * ─── 状态层 ─────────────────────────────────────────────────────
 *   hovered / playing / starAnim / confirmDelete                 悬停、播放、收藏动画和删除确认状态
 *   playback                                                     共享播放器状态与当前归属
 *
 * ─── 展示层 ────────────────────────────────────────────────────
 *   CreationAudioResultCard                                      配音结果卡、波形、收藏、批量选择和媒体操作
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

import { useEffect, useRef, useState } from 'react';
import MediaLoadStatus from '../feedback/MediaLoadStatus';
import Checkbox from '../Checkbox';
import ConfirmDialog from '../ConfirmDialog';
import LoadingAnimation from '../LoadingAnimation';
import CreationCardActionButton from './CreationCardActionButton';
import CreationDubbingPromptPreview from './CreationDubbingPromptPreview';
import { DeleteIcon, FavoriteIcon } from '../ui';
import {
  getVoicePreviewState,
  retryVoicePreview,
  stopVoicePreview,
  subscribeVoicePreviewState,
  toggleVoicePreview,
} from '../../utils/voicePreviewPlayer';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const WAVEFORM_HEIGHTS = [
  14, 20, 11, 18, 24, 16, 22, 10, 19, 15,
  23, 12, 17, 21, 13, 18, 11, 20, 15, 22,
  13, 18, 10, 21, 16, 23, 12, 19, 14, 20,
  11, 22, 17, 15, 24, 13, 18, 10, 21, 16,
];

export default function CreationAudioResultCard({
  id = '',
  audioId = '',
  playbackKey = '',
  status,
  audioUrl,
  prompt,
  advancedEnabled = false,
  onDownload,
  onDelete,
  onCardClick,
  batchMode = false,
  isSelected = false,
  onToggleSelect,
  selectionDisabled = false,
  selectionCheckboxPosition = 'right',
  reserveSelectionSpace = true,
  favorited = false,
  onToggleFavorite,
  showFavorite = true,
  showSelection = true,
  actions,
  actionsWidth = 56,
  height,
  aspectRatio = '16/9',
  overlayActions = false,
  fillWaveform = false,
  retainUnavailableLayout = false,
  bordered = false,
  cardDraggable = false,
  onCardDragStart,
}) {
  const [hovered, setHovered] = useState(false);
  const [playback, setPlayback] = useState(() => getVoicePreviewState());
  const [starAnim, setStarAnim] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const suppressCardDrag = useRef(false);
  const isDone = status === 'done' && audioUrl;
  const showAudioLayout = isDone || (retainUnavailableLayout && status === 'done');
  const audioKey = String(playbackKey || audioId || id || `${audioUrl}:${prompt || ''}`);
  const media = playback.key === audioKey ? playback : { status: 'idle' };
  const playing = media.status === 'playing';

  function handleStarClick(e) {
    e.stopPropagation();
    setStarAnim(true);
    setTimeout(() => setStarAnim(false), 300);
    onToggleFavorite?.();
  }

  useEffect(() => subscribeVoicePreviewState(setPlayback), []);

  useEffect(() => () => stopVoicePreview(audioKey), [audioKey, audioUrl]);

  async function handlePlayClick(event) {
    event.stopPropagation();
    if (!isDone) return;

    try {
      await toggleVoicePreview({ key: audioKey, url: audioUrl });
    } catch {
      // 播放失败时由共享播放器清理播放状态。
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
      <div
        data-canvas-audio-drag-handle={cardDraggable ? 'true' : undefined}
        draggable={cardDraggable || undefined}
        onDragStart={cardDraggable ? handleCardDragStart : undefined}
        onPointerDownCapture={cardDraggable ? (event) => {
          suppressCardDrag.current = Boolean(event.target.closest?.('button, a, input, textarea, select, [data-canvas-card-no-drag="true"]'));
        } : undefined}
        style={{ width: '100%', height, aspectRatio: height ? undefined : aspectRatio, borderRadius: '8px', border: bordered ? `1px solid ${hovered ? '#FFFFFF26' : '#FFFFFF14'}` : undefined, boxSizing: bordered ? 'border-box' : undefined, overflow: 'hidden', backgroundColor: hovered ? '#242424' : '#1A1A1A', transition: 'background-color 0.15s, border-color 0.15s', position: 'relative', cursor: isDone && !selectionDisabled ? 'pointer' : 'default', outline: isSelected ? '2px solid #2DC3E1' : 'none', outlineOffset: '-2px', opacity: selectionDisabled ? 0.6 : 1, userSelect: 'none', WebkitUserSelect: 'none' }}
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
          <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '12px', padding: batchMode && selectionCheckboxPosition === 'left' && reserveSelectionSpace ? '36px 16px 16px' : '16px', boxSizing: 'border-box' }}>
            <MediaLoadStatus visual showLoading={false} {...media} overlay={false} onPause={handlePlayClick} onRetry={() => retryVoicePreview(audioKey)} onPlay={handlePlayClick} />
            <CreationDubbingPromptPreview
              prompt={prompt}
              advancedEnabled={advancedEnabled}
              title={prompt || ''}
              style={{ width: '100%', minHeight: 0, flex: 1, overflow: 'hidden', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 3, fontSize: '14px', lineHeight: '150%', color: '#FFFFFF99' }}
            />
            {!isDone && <span style={{ fontSize: '12px', color: '#FFFFFF66' }}>音频暂不可播放</span>}
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%', paddingRight: !overlayActions && !batchMode && (actions !== null || (actions === undefined && hovered)) ? `${actionsWidth}px` : 0, boxSizing: 'border-box', flexShrink: 0 }}>
              <button
                type="button"
                disabled={!isDone}
                title={!isDone ? '音频暂不可播放' : undefined}
                aria-label={!isDone ? '音频暂不可播放' : media.status === 'loading' ? '取消加载' : playing ? '暂停播放' : '播放配音'}
                onClick={handlePlayClick}
                style={{ width: '32px', height: '32px', borderRadius: '50%', border: 'none', opacity: isDone ? 1 : 0.4, backgroundColor: '#2DC3E1', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: isDone ? 'pointer' : 'not-allowed', padding: 0, flexShrink: 0 }}
              >
                {playing ? (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="6" y="4" width="3" height="12" rx="1" fill="#FFFFFF" /><rect x="11" y="4" width="3" height="12" rx="1" fill="#FFFFFF" /></svg>
                ) : (
                  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M7 4L16 10L7 16V4Z" fill="#FFFFFF" /></svg>
                )}
              </button>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', gap: '2px', height: '24px', flex: 1, minWidth: 0, overflow: 'hidden' }}>
                {isDone && WAVEFORM_HEIGHTS.map((height, i) => (
                  <div
                    key={i}
                    style={{
                      width: '3px',
                      flexShrink: fillWaveform ? 1 : 0,
                      flexGrow: fillWaveform ? 1 : 0,
                      minWidth: fillWaveform ? 0 : undefined,
                      borderRadius: '2px',
                      backgroundColor: '#2DC3E180',
                      opacity: 0.4,
                      height: `${height}px`,
                      transformOrigin: 'center',
                      animationName: playing ? 'creation-audio-waveform' : 'none',
                      animationDuration: '0.8s',
                      animationTimingFunction: 'ease-in-out',
                      animationIterationCount: 'infinite',
                      animationDelay: playing ? `${(i % 6) * 0.08}s` : '0s',
                      transition: 'opacity 0.2s',
                    }}
                  />
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ color: '#FFFFFF33', fontSize: '12px', fontFamily: FONT }}>生成失败</span>
          </div>
        )}

        {showSelection && batchMode && showAudioLayout && (
          <div style={{ position: 'absolute', top: '8px', [selectionCheckboxPosition === 'left' ? 'left' : 'right']: '8px', zIndex: 1 }}>
            <Checkbox checked={isSelected} hovered={hovered} disabled={selectionDisabled} />
          </div>
        )}

        {showFavorite && isDone && !batchMode && (hovered || favorited) && (
          <button
            type="button"
            onClick={handleStarClick}
            aria-label={favorited ? '取消收藏' : '收藏配音'}
            style={{ position: 'absolute', top: '8px', right: '8px', width: '24px', height: '24px', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000080', border: 'none', cursor: 'pointer', transform: starAnim ? 'scale(1.4)' : 'scale(1)', transition: 'transform 0.15s cubic-bezier(0.34, 1.56, 0.64, 1)', zIndex: 1 }}
          >
            <FavoriteIcon filled={favorited} />
          </button>
        )}

        {actions !== undefined ? (!batchMode && actions) : hovered && isDone && !batchMode && (
          <>
            <div style={{ position: 'absolute', bottom: '20px', right: '8px', display: 'flex', gap: '4px' }} onClick={(e) => e.stopPropagation()}>
              <CreationCardActionButton
                tooltip="下载"
                onClick={onDownload}
                icon={<svg width="16" height="16" viewBox="0 0 16 16" fill="none"><path d="M8.003 11.3V2" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 7.333L8 11.333L12 7.333" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 14H12" stroke="#FFFFFF" strokeLinecap="round" strokeLinejoin="round" /></svg>}
              />
              <CreationCardActionButton
                tooltip="删除"
                onClick={() => setConfirmDelete(true)}
                icon={<DeleteIcon size={16} color="#FFFFFF" />}
              />
            </div>
          </>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          title="确认删除"
          description="删除后无法恢复，确定要删除这段配音吗？"
          confirmText="删除"
          onConfirm={() => { setConfirmDelete(false); onDelete?.(); }}
          onCancel={() => setConfirmDelete(false)}
          zIndex={1100}
        />
      )}
    </>
  );
}
