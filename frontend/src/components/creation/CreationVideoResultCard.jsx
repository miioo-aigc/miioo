import CreationReEditIcon from './CreationReEditIcon';
/**
 * @file CreationVideoResultCard.jsx
 * @structure-index
 * 2026-10-23 媒体等待、失败及一次联网重载；恢复后点击播放。
 *
 * ─── 状态层 ─────────────────────────────────────────────────────
 *   hovered                         卡片悬停状态
 *   extractingLastFrame                                         尾帧提取中的单卡片加载状态
 *   RecoverableVideoPreview                                     媒体加载与悬停播放
 *
 * ─── 展示层 ────────────────────────────────────────────────────
 *   视频预览、加载/失败状态和批量选择标记
 *   保存到资产、重新编辑、尾帧转首帧和视频编辑操作
 *
 * ─── 副作用 ────────────────────────────────────────────────────
 *   RecoverableVideoPreview                                     失败恢复后点击播放
 *
 *   2026-12-01 会话分组结果支持直角显示，旧版默认圆角保留。
 *
 * ─── 更新记录 ──────────────────────────────────────────────────
 *   2026-07-16  从 CreationPage.jsx 抽离视频结果卡片；页面通过显式 props 注入业务回调
 *   2026-08-17  下载统一透传页面正式下载回调，结果卡不再请求短时媒体链接
 *   2026-08-21  尾帧提取期间显示单卡片 DotsLoading，并防止重复触发
 *   2026-08-25  创作历史占位卡复用 LoadingAnimation，宽度 88px、高度按比例自适应
 *   2026-08-26  视频卡片使用后端封面地址作为静态预览
 */

import RecoverableVideoPreview from './RecoverableVideoPreview';
import { useState } from 'react';
import CreationCardToolbar from './CreationCardToolbar';
import VideoEditIcon from './CreationDetailEditIcon';
import { showGlobalToast } from '../../stores/toastStore';
import DotsLoading from '../DotsLoading';
import LoadingAnimation from '../LoadingAnimation';
import CreationCardActionButton from './CreationCardActionButton';


const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

export default function CreationVideoResultCard({ status, videoUrl, posterUrl = '', displayAspectRatio, grouped = false, onReEdit, onUseAsFirstFrame, onSaveToAsset, onVideoEdit, onDownload, onCardClick, batchMode = false, isSelected = false, onToggleSelect }) {

  const [hovered, setHovered] = useState(false);
  const [extractingLastFrame, setExtractingLastFrame] = useState(false);

  

  const isDone = status === 'done' && videoUrl;


  async function handleUseAsFirstFrame() {
    if (extractingLastFrame) return;
    setExtractingLastFrame(true);
    try {
      await onUseAsFirstFrame?.();
    } finally {
      setExtractingLastFrame(false);
    }
  }

  return (
    <>
      <div
        style={{
          width: '100%',
          aspectRatio: displayAspectRatio || '16/9',
          borderRadius: grouped ? '0px' : '8px',
          overflow: 'hidden',
          backgroundColor: hovered ? '#343434' : '#272727',
          transition: 'background-color 0.15s',
          position: 'relative',
          cursor: isDone ? 'pointer' : 'default',
          outline: isSelected ? '2px solid #2DC3E1' : 'none',
          outlineOffset: '-2px',
        }}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onClick={() => {
          if (batchMode && isDone) { onToggleSelect?.(); return; }
          if (!batchMode && isDone) { onCardClick?.(); }
        }}
      >
        {status === 'loading' ? (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <LoadingAnimation width={88} />
          </div>
        ) : isDone ? (
          <RecoverableVideoPreview src={videoUrl} poster={posterUrl} hovered={hovered} objectFit={displayAspectRatio ? 'contain' : 'cover'} />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <span style={{ color: '#FFFFFF99', fontSize: '12px', fontFamily: FONT }}>生成失败</span>
          </div>
        )}

        {/* Batch mode: checkbox overlay */}
        {batchMode && isDone && (
          <div style={{
            position: 'absolute', top: '8px', right: '8px',
            width: '18px', height: '18px', borderRadius: '4px', zIndex: 1,
            border: isSelected ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.5)',
            backgroundColor: isSelected ? '#2DC3E1' : 'rgba(0,0,0,0.5)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          }}>
            {isSelected && (
              <svg width="10" height="8" viewBox="0 0 10 8" fill="none">
                <path d="M1 4L3.5 6.5L9 1" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            )}
          </div>
        )}

        {hovered && isDone && !batchMode && <button type="button" aria-label="保存到资产" onClick={(event) => {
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

        {/* Hover overlays */}
        {isDone && !batchMode && (
          <>
            {/* Bottom-right: action buttons */}
            <CreationCardToolbar visible={hovered}>
              <CreationCardActionButton integrated
                tooltip="重新编辑"
                onClick={() => onReEdit?.()}
                icon={<CreationReEditIcon />}
              />
             <CreationCardActionButton integrated
               tooltip="尾帧用作首帧参考"
               onClick={handleUseAsFirstFrame}
               disabled={extractingLastFrame}
               icon={<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="2" width="12" height="12" rx="1" /><path d="M5 2v12m6-12v12M2 5h3m6 0h3M2 11h3m6 0h3M7 6l2 2-2 2" /></svg>}
             />
              {['智能超清', '去字幕', '选帧', '剪辑'].map((label) => <CreationCardActionButton key={label} integrated tooltip={label} icon={<VideoEditIcon label={label} size={16} />} onClick={() => {
                if (onVideoEdit) onVideoEdit(label);
                else showGlobalToast('视频编辑入口尚未接入', 'info');
              }} />)}
                          <CreationCardActionButton integrated tooltip="下载" onClick={onDownload} icon={<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v9M4 7l4 4 4-4M4 14h8" /></svg>} />
            </CreationCardToolbar>
          </>
        )}

        {extractingLastFrame && (
          <div
            aria-label="正在提取尾帧"
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: 'rgba(0, 0, 0, 0.58)',
              cursor: 'wait',
            }}
          >
            <DotsLoading size={5} color="#2DC3E1" gap={4} />
          </div>
        )}
      </div>

    </>
  );
}
