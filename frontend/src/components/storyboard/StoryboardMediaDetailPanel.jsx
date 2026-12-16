import { useState } from 'react';
import ConfirmDialog from '../ConfirmDialog';
import ProjectMediaDetailPanel from '../creation/ProjectMediaDetailPanel';
import ProjectDetailReferences from '../creation/ProjectDetailReferences';
import Toggle from '../Toggle';

/** 分镜详情编排：共用详情样式，保留首尾帧和多媒体引用分组。 */
export default function StoryboardMediaDetailPanel({ video, media, prompt, promptContent, frameReferenceMode, referenceGroups, parameterEntries = [], createdAt, onDownload, onDelete, onSaveToAsset, onFinalizeChange }) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { subjects = [], references = [], firstFrames = [], lastFrames = [], videos = [], audios = [] } = referenceGroups || {};
  const imageReferences = [...subjects, ...references];
  const groups = video && frameReferenceMode
    ? [['首帧', firstFrames], ['尾帧', lastFrames]]
    : [['参考图', [...imageReferences, ...firstFrames, ...lastFrames]], ['参考视频', videos.map((item) => ({ ...item, media_type: 'video' }))], ['参考音频', audios.map((item) => ({ ...item, media_type: 'audio' }))]];
  return <>
    <ProjectMediaDetailPanel
      video={video}
      onSaveToAsset={onSaveToAsset ? () => onSaveToAsset(media) : undefined}
      prompt={prompt}
      promptContent={promptContent}
      turn={{ edit_mode: media?.edit_mode, edit_type: media?.edit_type }}
      extraTags={parameterEntries.map(({ value }) => value)}
      timestamp={createdAt}
      references={groups.map(([title, items]) => <ProjectDetailReferences key={title} title={title} items={items} />)}
      onDownload={onDownload ? () => onDownload(media) : undefined}
      onDelete={onDelete ? () => setConfirmDelete(true) : undefined}
    >
      {onFinalizeChange && !media?.localEdit && <div className="flex items-center justify-between border-b border-white/[0.04] pb-[12px]"><span>是否定稿</span><Toggle value={Boolean(media?.is_finalized)} onChange={next => onFinalizeChange(media, next)} /></div>}
    </ProjectMediaDetailPanel>
    {confirmDelete && <ConfirmDialog title="确认删除" description={'删除后无法恢复，确定要删除这' + (video ? '个视频' : '张图片') + '吗？'} confirmText="删除" onConfirm={() => { setConfirmDelete(false); onDelete?.(media); }} onCancel={() => setConfirmDelete(false)} zIndex={1300} />}
  </>;
}
