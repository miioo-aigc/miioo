/**
 * @file CreationResultState.jsx
 * @structure-index
 * 状态：滚动容器、分页哨兵和自动填充计数；输入回填由 useCreationResultPrefill 持有。
 * 数据：buildCreationResultCards 保留媒体类型、原卡片索引与动作所需字段。
 * 副作用：contentScopeKey 变化重置滚动，IntersectionObserver 和 RAF 触发历史分页。
 * 渲染：按卡片 type 分发三类结果；genType 仅用于底部输入配置与禁用状态。
 * 回调：收藏、删除、下载、详情和生成仍显式回到页面；原有动作签名保持。
 * 2026-11-30：分离结果投影和回填 Hook，为会话内容与输入类型解耦准备边界。
 * 原有原图参考、视频详情补全、尾帧预览、逐结果展示及配音展开行为保留。
 */

import { buildCreationResultCards } from './CreationResultData';
import ListLoading from '../feedback/ListLoading';
import { useEffect, useRef } from 'react';
import { useCreationResultPrefill } from './useCreationResultPrefill';
import DotsLoading from '../DotsLoading';
import CreationAudioResultCard from './CreationAudioResultCard';
import CreationImageResultCard from './CreationImageResultCard';
import CreationVideoResultCard from './CreationVideoResultCard';
import CreationInputDock from './CreationInputDock';
import { creationEditScope } from './CreationEditResults';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
export default function CreationResultState({
  generations,
  contentScopeKey,
  onGenerate,
  genType,
  onGenTypeChange,
  model,
  onModelChange,
  modelOptions,
  creationParams,
  onDeleteCard,
  batchMode = false,
  selected,
  onToggleSelect,
  onSwitchToFrameMode,
  onVideoCardClick,
  onAudioCardClick,
  onDownloadCard,
  favorites,
  toggleFavorite,
  showToast,
  onBeforeModelOpen,
  isGenerating = false,
  historyLoading = false,
  historyHasMore = false,
  onLoadMore,
  autoFillLimit = Infinity,
  activeCount = 0,
  capabilitiesMap = {},
  onCancelGeneration,
  renderInputCard,
  dubbingParamsExpanded = false,
  onDubbingParamsExpandedChange,
}) {
  const scrollRef = useRef(null);
  const sentinelRef = useRef(null);
  const autoFillCountRef = useRef(0);
  const {
    prefillVersion, prefillData, reeditPending,
    reeditVideo, applyFirstFrame, reeditImage, applyReference,
  } = useCreationResultPrefill({ showToast, onSwitchToFrameMode });

  const allCards = buildCreationResultCards(generations);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 0;
    }
    autoFillCountRef.current = 0;
  }, [contentScopeKey]);

  // ── 滚动到底加载更多（IntersectionObserver） ────────────────────────────────
  useEffect(() => {
    if (!sentinelRef.current || !onLoadMore) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && historyHasMore && !historyLoading) {
          onLoadMore();
        }
      },
      { root: scrollRef.current, rootMargin: '120px', threshold: 0 }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [historyHasMore, historyLoading, onLoadMore]);

  // ── 视口未满时自动加载下一页 ───────────────────────────────────────────────
  useEffect(() => {
    if (!historyHasMore || historyLoading || !onLoadMore) return;
    const container = scrollRef.current;
    if (!container) return;
    const raf = requestAnimationFrame(() => {
      const underfilled = container.scrollHeight <= container.clientHeight + 1;
      if (underfilled && autoFillCountRef.current < autoFillLimit) {
        autoFillCountRef.current += 1;
        onLoadMore();
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [autoFillLimit, contentScopeKey, generations.length, historyHasMore, historyLoading, onLoadMore]);

  const inputDisabled = isGenerating && (genType === 'dubbing' || genType === 'music');
  const inputCardProps = {
    onGenerate: (...args) => {
      if (reeditPending) {
        showToast?.('warning', '参考素材正在恢复，请稍后再发送');
        args[0]?.onFail?.(args[0]?.prompt);
        return { success: false };
      }
      return onGenerate?.(...args);
    },
    onCancelGeneration,
    disabled: inputDisabled || reeditPending,
    width: '100%',
    genType,
    onGenTypeChange,
    model,
    onModelChange,
    modelOptions,
    creationParams,
    prefillVersion,
    prefillData,
    onBeforeModelOpen,
    showToast,
    activeCount,
    capabilitiesMap,
    dubbingParamsExpanded,
    onDubbingParamsExpandedChange,
  };

  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        minHeight: 0,
        alignSelf: 'stretch',
        overflow: 'hidden',
      }}
    >
      <div
        ref={scrollRef}
        style={{
          position: 'absolute',
          inset: 0,
          padding: '8px 24px 220px',
          overflowY: 'auto',
          overflowX: 'hidden',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
            width: '100%',
            rowGap: '16px',
            columnGap: '16px',
            alignContent: 'flex-start',
          }}
        >
          {isGenerating && allCards.length === 0 && (
            <div style={{
              width: '100%', aspectRatio: '16/9', borderRadius: '8px',
              background: 'rgba(255,255,255,0.04)',
              border: '1px solid rgba(255,255,255,0.06)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              flexShrink: 0,
            }}>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                <div style={{
                  width: '32px', height: '32px', borderRadius: '50%',
                  border: '2.5px solid rgba(255,255,255,0.10)',
                  borderTopColor: '#2DC3E1',
                  animation: 'spin 1s linear infinite',
                }} />
                <span style={{ fontFamily: FONT, fontSize: '13px', lineHeight: '18px', color: 'rgba(255,255,255,0.30)' }}>
                  正在创作…
                </span>
              </div>
            </div>
          )}

          {allCards.map((card) => {
            const { key, ...cardProps } = card;
            if (card.type === 'audio') {
              return (
                <CreationAudioResultCard
                  key={key}
                  playbackKey={key}
                  {...cardProps}
                  batchMode={batchMode}
                  isSelected={batchMode && selected?.has(key)}
                  onToggleSelect={() => onToggleSelect?.(key)}
                  favorited={favorites?.has(key)}
                  onToggleFavorite={() => toggleFavorite?.(key)}
                  onDownload={() => onDownloadCard?.(card)}
                  onDelete={() => onDeleteCard?.(card.genId, card.cardIndex)}
                  onCardClick={() => onAudioCardClick?.(card)}
                />
              );
            }
            if (card.type === 'video') {
              return (
                <CreationVideoResultCard
                  key={key}
                  {...cardProps}
                  batchMode={batchMode}
                  isSelected={batchMode && selected?.has(key)}
                  onToggleSelect={() => onToggleSelect?.(key)}
                  onCardClick={() => onVideoCardClick?.(card)}
                  favorited={favorites?.has(key)}
                  onToggleFavorite={() => toggleFavorite?.(key)}
                  onDownload={() => onDownloadCard?.(card)}
                  onReEdit={() => reeditVideo(card)}
                  onUseAsFirstFrame={() => applyFirstFrame(card)}
                  onDelete={() => onDeleteCard?.(card.genId, card.cardIndex)}
                />
              );
            }
            return (
              <CreationImageResultCard
                key={key}
                {...cardProps}
                onGenerateImage={(params) => new Promise((resolve, reject) => {
                  onGenerate({ ...params, onSubmitted: resolve, onSubmissionError: reject, onCancel: () => reject(new Error('创作请求已取消')) });
                })}
                editScope={creationEditScope(card)}
                batchMode={batchMode}
                isSelected={batchMode && selected?.has(key)}
                onToggleSelect={() => onToggleSelect?.(key)}
                onReEdit={() => reeditImage(card)}
                onUseAsRef={() => applyReference(card)}
                favorited={favorites?.has(key)}
                onToggleFavorite={() => toggleFavorite?.(key)}
                onDownload={() => onDownloadCard?.(card)}
                onDelete={() => onDeleteCard?.(card.genId, card.cardIndex)}
              />
            );
          })}
        </div>
        <div ref={sentinelRef} style={{ height: '1px', flexShrink: 0 }} />
        {(historyLoading && allCards.length > 0) && (
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '24px 0', gap: '8px' }}>
            <ListLoading more />
          </div>
        )}
      </div>

      {!isGenerating && allCards.length === 0 && historyLoading && (
        <div style={{
          position: 'absolute',
          top: 0, left: 0, right: 0, bottom: 0,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: '12px',
          zIndex: 0,
          pointerEvents: 'none',
        }}>
          <DotsLoading size={6} color="#2DC3E1" gap={4} />

        </div>
      )}

      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '50%',
          background: 'linear-gradient(to bottom, transparent, #161616)',
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      <CreationInputDock
        expanded={genType === 'dubbing' && dubbingParamsExpanded}
        collapsedWidth="min(800px, calc(100% - 64px))"
        zIndex={2}
      >
        {renderInputCard?.(inputCardProps)}
      </CreationInputDock>
    </div>
  );
}
