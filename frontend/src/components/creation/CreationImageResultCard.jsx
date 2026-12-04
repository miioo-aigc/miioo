import CreationReEditIcon from './CreationReEditIcon';
/**
 * @file CreationImageResultCard.jsx
 * @structure-index
 * 2026-10-26：媒体加载改用像素动效，失败刷新及继续播放仅显示图标。
 *
 * ─── 状态层 ─────────────────────────────────────────────────────
 *   hovered / detailOpen / initialEdit              卡片悬停、详情和直接编辑入口状态 L41
 *
 * ─── 展示层 ────────────────────────────────────────────────────
 *   CreationImageResultCard                                      图片结果卡片、批量选择和媒体操作 L40
 *   ImageDetailModal                                             共享图片详情弹窗 L82
 *
 * ─── 依赖边界 ──────────────────────────────────────────────────
 *   只通过 props 接收图片数据和业务回调；不读取 CreationPage 闭包变量
 *   图片下载通过 onDownload 回调回到页面；详情弹窗由共享组件负责
 *
 * ─── 更新记录 ──────────────────────────────────────────────────
 *   2026-10-23  图片本体复用加载、失败及有限联网恢复
 *   2026-10-21  暂停的本地编辑任务与明确生成失败区分，保留原结果
 *   2026-07-16  从 CreationPage.jsx 抽离图片结果卡片及图片详情弹窗；页面通过显式 props 注入业务回调
 *   2026-08-17  下载统一透传页面正式下载回调，详情弹窗不再请求短时媒体链接
 *   2026-08-18  详情参考图改用固定加载槽，加载或失败均不影响字段显示
 *   2026-08-25  创作历史占位卡复用 LoadingAnimation，宽度 88px、高度按比例自适应
 *   2026-09-04  图片详情统一复用共享 ImageDetailModal
 *   2026-09-08  显式透传多机位创作回调，结果仍由来源列表管理
 *   2026-10-08  编辑结果通过创作 Store 新增占位；卡片不再附带渲染结果
 */

import AsyncImagePreview from '../AsyncImagePreview';
import { useState } from 'react';
import LoadingAnimation from '../LoadingAnimation';
import CreationCardActionButton from './CreationCardActionButton';
import CreationCardToolbar from './CreationCardToolbar';
import ImageDetailModal from '../ImageDetailModal';
import ImageEditIcon from '../image-edit/ImageEditIcon';
import { SHOW_MULTI_ANGLE_ENTRIES } from '../../config/MultiAngleEntryVisibility';
import useLocalImageEdits from '../../hooks/useLocalImageEdits';
import { showGlobalToast } from '../../stores/toastStore';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

export default function CreationImageResultCard({ edit_type, edit_mode, source_asset_id, metadata_json, status, imageUrl, originalUrl, prompt, promptHTML, model, ratio, resolution, refImages, createdAt, onReEdit, onUseAsRef, onSaveToAsset, onDownload, onDelete, batchMode = false, isSelected = false, onToggleSelect, onGenerateImage, editScope, onCreateImage, conversationMode = false, grouped = false, displayAspectRatio, localEdit = false, backendId }) {
  const [hovered, setHovered] = useState(false);
  const [detailOpen, setDetailOpen] = useState(false);
  const [initialEdit, setInitialEdit] = useState(null);
  const isDone = status === 'done' && imageUrl;
  const scope = editScope || `creation:${backendId || originalUrl || imageUrl}`;
  const edits = useLocalImageEdits(conversationMode ? null : scope);
  const unavailable = () => showGlobalToast('本地编辑图片暂不支持此操作', 'info');
  if (localEdit) {
    onReEdit ||= unavailable;
    onUseAsRef ||= unavailable;
  }


  return (
    <>
      <div style={{ width: '100%', aspectRatio: displayAspectRatio || (grouped ? (ratio || '1:1').replace(":", "/") : '16/9'), borderRadius: grouped ? '0px' : '8px', overflow: 'hidden', backgroundColor: hovered ? '#343434' : '#272727', transition: 'background-color 0.15s', position: 'relative', cursor: isDone ? 'pointer' : 'default', outline: isSelected ? '2px solid #2DC3E1' : 'none', outlineOffset: '-2px' }} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onClick={() => { if (batchMode && isDone) { onToggleSelect?.(); return; } if (isDone) { setInitialEdit(null); setDetailOpen(true); } }}>
        {status === 'loading' ? <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><LoadingAnimation width={88} /></div> : isDone ? <AsyncImagePreview visual plain src={imageUrl} alt="" imageStyle={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }} /> : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><span style={{ color: status === 'paused' ? '#FFFFFF33' : '#FFFFFF99', fontSize: '12px', fontFamily: FONT }}>{status === 'paused' ? '处理暂停，原任务已保留' : '生成失败'}</span></div>}

        {batchMode && isDone && <div style={{ position: 'absolute', top: '8px', right: '8px', width: '18px', height: '18px', borderRadius: '4px', zIndex: 1, border: isSelected ? '1px solid #2DC3E1' : '1px solid rgba(255,255,255,0.5)', backgroundColor: isSelected ? '#2DC3E1' : 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{isSelected && <svg width="10" height="8" viewBox="0 0 10 8" fill="none"><path d="M1 4L3.5 6.5L9 1" stroke="#000" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>}</div>}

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
        {isDone && !batchMode && <>
          <CreationCardToolbar visible={hovered}>
            <CreationCardActionButton integrated tooltip="重新编辑" onClick={() => onReEdit?.()} icon={<CreationReEditIcon />} />
            <CreationCardActionButton integrated tooltip="用作参考图" onClick={() => onUseAsRef?.()} icon={<svg width="16" height="16" viewBox="0.75 0.75 14.5 14.5" fill="none" strokeWidth="1.5"><path d="M12.667 7V13.333C12.667 13.702 12.368 14 12 14H2.667C2.298 14 2 13.702 2 13.333V4C2 3.632 2.298 3.333 2.667 3.333H8.788" stroke="currentColor" strokeMiterlimit="10" strokeLinecap="round" strokeLinejoin="round" /><path d="M4 10.344L6 7.667L7 8.667L8.167 6.833L10.667 10.344H4Z" stroke="currentColor" strokeMiterlimit="10" strokeLinecap="round" strokeLinejoin="round" /><path d="M11.334 3.333H14.001M12.664 1.932V4.598" stroke="currentColor" strokeMiterlimit="10" strokeLinecap="round" strokeLinejoin="round" /></svg>} />
            {['多机位', '局部重绘', '智能超清', '消除笔', '扩图', '裁剪', '翻转'].filter((label) => label !== '多机位' || SHOW_MULTI_ANGLE_ENTRIES).map((label) => <CreationCardActionButton key={label} integrated tooltip={label} icon={<ImageEditIcon label={label} size={16} />} onClick={() => { setInitialEdit(label); setDetailOpen(true); }} />)}
                        <CreationCardActionButton integrated tooltip="下载" onClick={onDownload} icon={<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v9M4 7l4 4 4-4M4 14h8" /></svg>} />
            </CreationCardToolbar>
        </>}
      </div>

      {detailOpen && <ImageDetailModal visualMedia initialEdit={initialEdit} card={{ edit_type, edit_mode, source_asset_id, metadata_json, imageUrl, originalUrl, creationAssetId: backendId, prompt, promptHTML, model, ratio, resolution, refImages, createdAt }} onCreateImage={conversationMode ? onCreateImage : edits.save} onGenerateImage={onGenerateImage} onClose={() => setDetailOpen(false)} onSaveToAsset={onSaveToAsset} onDelete={onDelete} onDownload={onDownload} />}
    </>
  );
}
