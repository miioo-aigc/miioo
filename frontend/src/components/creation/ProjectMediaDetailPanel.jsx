import CreationSaveAssetIcon from './CreationSaveAssetIcon';
import { showGlobalToast } from '../../stores/toastStore';
import { useContext } from 'react';
import { DeleteIcon, Tooltip } from '../ui';
import CopyPromptButton from '../ui/CopyPromptButton';
import CreationDetailScrollArea from './CreationDetailScrollArea';
import CreationConversationPromptTags from './CreationConversationPromptTags';
import CreationDetailEditIcon from './CreationDetailEditIcon';
import { ImageEditContext } from '../image-edit/ImageEditContext';
import { VideoEditContext } from '../video-edit/VideoEditContext';
import { SHOW_MULTI_ANGLE_ENTRIES } from '../../config/MultiAngleEntryVisibility';

/** 项目媒体详情展示层；定稿、引用与编辑结果归属由调用方维护。 */
export default function ProjectMediaDetailPanel({ children, references, prompt, turn = {}, extraTags = [], timestamp, video = false, showTools = true, onDownload, onDelete, onSaveToAsset }) {
  const imageEdit = useContext(ImageEditContext);
  const videoEdit = useContext(VideoEditContext);
  const tools = video ? ['智能超清', '去字幕', '选帧', '剪辑'] : [
    ...(SHOW_MULTI_ANGLE_ENTRIES ? ['多机位'] : []), '局部重绘', '智能超清', '消除笔', '扩图', '裁剪', '翻转',
  ];
  return <aside className="[&_p]:text-justify [&_p]:[text-justify:inter-character] [&_p]:[text-align-last:left]" style={{ width: '360px', flex: '0 0 360px', minHeight: 0, minWidth: 0, boxSizing: "border-box", display: 'flex', flexDirection: 'column', background: '#161616', borderLeft: '1px solid #FFFFFF0F', fontSize: '14px', lineHeight: '24px' }}>
    <div className="flex shrink-0 items-center justify-end gap-[8px] border-b border-white/[0.04] px-[20px] py-[12px]">
      <button type="button" onClick={() => onSaveToAsset ? onSaveToAsset() : showGlobalToast('保存到资产接口尚未接入', 'info')} className="mr-auto flex h-[34px] cursor-pointer items-center gap-[8px] border-0 bg-transparent p-0 text-white/80 hover:text-white" style={{ fontSize: '14px' }}><CreationSaveAssetIcon /><span>添加到资产</span></button>
      <div className="-mr-[8px] flex shrink-0 items-center gap-[8px]">
      {onDownload && <Tooltip label="下载"><button type="button" aria-label="下载" onClick={onDownload} className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-white/80 hover:text-white"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round"><path d="M8 2v9m-3-3 3 3 3-3M2 11v3h12v-3" /></svg></button></Tooltip>}
      {onDelete && <Tooltip label="删除"><button type="button" aria-label="删除" onClick={onDelete} className="flex h-[32px] w-[32px] cursor-pointer items-center justify-center border-0 bg-transparent p-0 text-white/80 hover:text-[#FF6B6B]"><DeleteIcon size={16} color="currentColor" /></button></Tooltip>}
      </div>
    </div>
    <CreationDetailScrollArea>
      {children && <div className="flex flex-col gap-[5.6px] px-[20px] pt-[12px] text-white/80">{children}</div>}
      {references}
      {prompt && <section className="flex flex-col gap-[5.6px] px-[20px] py-[8px]"><CopyPromptButton label="提示词" prompt={prompt} size={32} iconSize={16} /><p className="m-0 whitespace-pre-wrap break-words text-white/80" style={{ fontSize: '14px', lineHeight: '24px' }}>{prompt}</p></section>}
      <div className="px-[20px] py-[12px]"><CreationConversationPromptTags turn={turn} detail extraTags={extraTags} timestamp={timestamp} /></div>
    </CreationDetailScrollArea>
    {showTools && <div className="grid shrink-0 grid-cols-4 gap-[8px] px-[20px] py-[16px]">{tools.map((label) => <button key={label} type="button" aria-label={label} title={label} onClick={() => (video ? videoEdit : imageEdit)?.(label)} className="flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-[8px] rounded-[6px] border-0 bg-white-5 px-[8px] py-[12px] text-white/80 hover:bg-white/[0.08]"><CreationDetailEditIcon label={label} /><span className="max-w-full truncate" style={{ fontSize: '14px', lineHeight: '16px' }}>{label}</span></button>)}</div>}
  </aside>;
}
