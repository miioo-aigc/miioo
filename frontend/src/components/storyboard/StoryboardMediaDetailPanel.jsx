import { useState } from 'react';
import ConfirmDialog from '../ConfirmDialog';
import ProjectMediaDetailPanel from '../creation/ProjectMediaDetailPanel';
import ProjectDetailReferences from '../creation/ProjectDetailReferences';
import Toggle from '../Toggle';

/** 分镜详情编排：共用详情样式，保留首尾帧和多媒体引用分组。 */
export default function StoryboardMediaDetailPanel({ video, media, prompt, promptContent, completedAt, onDownload, onDelete, onSaveToAsset, onFinalizeChange }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const legacy = media.metadata?.gen_params || {};
  const generation = media.generation ?? {
    modelName: legacy.model || media.model, ratio: legacy.ratio ?? legacy.aspect_ratio ?? media.ratio,
    resolution: legacy.resolution ?? legacy.size ?? media.resolution, durationSeconds: legacy.duration ?? media.duration,
    mode: legacy.reference_mode, generateAudio: legacy.generate_audio,
  };
  const rawReferences = media.generation ? media.references : media.metadata?.asset_bindings;
  const references = (Array.isArray(rawReferences) ? rawReferences : []).filter(Boolean).map(item => ({
    ...item, mediaType: item.mediaType || item.media_type || 'image',
  }));
  const groups = [
    ['首帧', references.filter(item => item.role === 'first_frame')],
    ['尾帧', references.filter(item => item.role === 'last_frame')],
    ['参考图', references.filter(item => item.mediaType === 'image' && !['first_frame', 'last_frame'].includes(item.role))],
    ['参考视频', references.filter(item => item.mediaType === 'video')],
    ['参考音频', references.filter(item => item.mediaType === 'audio')],
  ];
  const mediaType = video ? 'video' : 'image';
  return <>
    <ProjectMediaDetailPanel
      video={video}
      onSaveToAsset={onSaveToAsset ? () => onSaveToAsset(media) : undefined}
      prompt={prompt}
      promptContent={promptContent}
      turn={{
        genType: mediaType, mediaType,
        edit_mode: generation?.editMode ?? media.edit_mode, edit_type: media.edit_type,
        modelRef: generation?.modelRef,
        modelName: generation?.modelName, ratio: generation?.ratio, resolution: generation?.resolution,
        duration: generation?.durationSeconds, refMode: generation?.mode, sound: generation?.generateAudio,
      }}
      timestamp={completedAt}
      references={groups.map(([title, items]) => <ProjectDetailReferences key={title} title={title} items={items} />)}
      onDownload={onDownload ? () => onDownload(media) : undefined}
      onDelete={onDelete ? () => setConfirmDelete(true) : undefined}
    >
      {onFinalizeChange && !media?.localEdit && <div className="flex items-center justify-between border-b border-white/[0.04] pb-[12px]"><span>是否定稿</span><Toggle value={Boolean(media?.is_finalized)} onChange={next => onFinalizeChange(media, next)} /></div>}
    </ProjectMediaDetailPanel>
    {confirmDelete && <ConfirmDialog title="确认删除" description={'删除后无法恢复，确定要删除这' + (video ? '个视频' : '张图片') + '吗？'} confirmText="删除" onConfirm={() => { setConfirmDelete(false); onDelete?.(media); }} onCancel={() => setConfirmDelete(false)} zIndex={1300} />}
  </>;
}
