import Button from '../ui/Button';
import { ASSET_CARD_ASPECT_RATIO } from './AssetFolderGridSizing';

/** 我的资产网格中的上传占位，沿用资产卡片尺寸，显示等待、进度和失败。 */
export default function AssetUploadCard({ upload, onCancel, onRemove }) {
  const failed = upload.status === 'failed';
  const uploading = upload.status === 'uploading';
  const progress = Math.min(100, Math.max(0, upload.progress || 0));
  const name = upload.name.replace(/\.[^.]+$/, '') || upload.name;
  return (
    <div className="relative flex min-w-0 flex-col justify-center gap-[8px] rounded-medium border border-white/10 bg-surface-card px-[12px] py-[12px]" style={{ aspectRatio: ASSET_CARD_ASPECT_RATIO }}>
      <div role="status" className={`text-center text-[14px] ${failed ? 'text-text-danger' : 'text-white/65'}`}>
        {failed ? '上传失败' : uploading ? `正在上传 ${progress}%` : '等待上传'}
      </div>
      {uploading && <div role="progressbar" aria-label={`上传${name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress} className="h-[4px] overflow-hidden rounded bg-white/10"><div className="h-full bg-brand-main transition-[width]" style={{ width: `${progress}%` }} /></div>}
      {failed && <p className="m-0 line-clamp-2 text-center text-[12px] text-text-secondary">{upload.error}</p>}
      <div className="flex justify-center">
        {uploading && <Button variant="link" onClick={onCancel}>取消</Button>}
        {failed && <Button variant="link" onClick={onRemove}>移除</Button>}
      </div>
      <span className="absolute bottom-[8px] left-[12px] right-[12px] truncate text-[14px] leading-[20px] text-white">{name}</span>
    </div>
  );
}
