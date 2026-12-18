import { useCreationModelName } from '../../hooks/useCreationModelName';
import { formatReferenceMode } from '../../utils/referenceMode';
import CreationDetailEditIcon from './CreationDetailEditIcon';
import { EDIT_MODE_LABELS, IMAGE_EDIT_SCENES, mayShowEditPrompt, readEditMetadata } from '../../utils/MediaEditPolicy';

const hasValue = value => value != null && value !== '';

/** Read the submitted round snapshot only; never use the current input settings. */
export default function CreationConversationPromptTags({ turn, detail = false, extraTags = [], timestamp }) {
  const data = { ...turn, ...(turn.generation || {}), ...(turn.input || {}) };
  const edit = readEditMetadata(data);
  const isEdit = Boolean(edit.edit_mode || edit.edit_type);
  const modelName = data.modelName?.trim() || data.model?.trim();
  const catalogName = useCreationModelName(isEdit || modelName ? null : data.modelRef, data.mediaType);
  const audio = data.genType === 'dubbing' || turn.cards?.some((card) => card.type === 'audio');
  const video = edit.edit_type === 'video_edit' || data.genType === 'video' || turn.cards?.some((card) => card.type === 'video');
  const duration = String((video ? data.videoDuration : null) ?? data.duration ?? '').trim();
  let parameters;
  if (data.sceneKey === IMAGE_EDIT_SCENES.upscale) {
    parameters = [data.ratio, data.resolution];
  } else if (data.sceneKey === IMAGE_EDIT_SCENES.outpaint) {
    const geometry = data.parameters?.geometry;
    parameters = [['top', '上'], ['right', '右'], ['bottom', '下'], ['left', '左']]
      .filter(([side]) => geometry?.[side] > 0)
      .map(([side, label]) => `${label} ${geometry[side]}px`);
  } else {
    parameters = [
      !isEdit && (modelName || catalogName),
      isEdit && hasValue(data.scale) ? data.scale + '×' : null,
      isEdit && data.flipDirection,
      edit.edit_mode === 'audio_speed' && hasValue(data.speed) ? data.speed + '×' : null,
      edit.edit_mode === 'audio_trim' && data.start_time != null && data.end_time != null ? data.start_time.toFixed(1) + '–' + data.end_time.toFixed(1) + '秒' : null,
      !audio && (video ? data.videoRatio || data.ratio : data.ratio),
      !audio && (video ? data.videoResolution || data.resolution : data.resolution),
      (video || audio) && duration && `${duration}秒`,
      video && formatReferenceMode(data.refMode, data.refModeLabel),
      video && typeof data.sound === 'boolean' && (data.sound ? '有声音' : '无声音'),
      !video && !audio && hasValue(data.count) ? `${data.count}张` : null,
      audio && data.voiceName,
      audio && edit.edit_mode !== 'audio_speed' && hasValue(data.speed) ? `语速 ${data.speed}×` : null,
      audio && hasValue(data.pitch) ? `声调 ${data.pitch}` : null,
      audio && hasValue(data.volume) ? `音量 ${data.volume}` : null,
    ];
  }
  const tags = [isEdit && (EDIT_MODE_LABELS[edit.edit_mode] || '二次编辑'), ...parameters, ...extraTags]
    .filter(value => value !== false && hasValue(value));
  const operationLabel = isEdit ? tags[0] : null;
  const displayTags = isEdit ? [tags.length > 1 ? operationLabel + '：' + tags.slice(1).join(' · ') : operationLabel] : tags;
  if (timestamp) displayTags.push(timestamp);
  if (!displayTags.length) return null;
  return <div aria-label="本轮操作与参数" style={detail ? { fontSize: '14px', lineHeight: '20px' } : { fontSize: '12px', lineHeight: '20px' }} className={(detail || !mayShowEditPrompt(data) || !String(data.prompt || '').trim() ? '' : 'mt-[8px] ') + "flex flex-wrap gap-[6px] text-text-secondary"}>
    {displayTags.map((tag, index) => <span key={index} className={"inline-flex min-w-0 max-w-full items-center gap-[4px] leading-[20px] rounded-[4px] px-[8px] py-[2px] " + (isEdit && index === 0 ? 'bg-white/[0.12] text-white/90' : 'bg-white-5')}>
      {isEdit && index === 0 && <span aria-hidden="true" className="inline-flex h-[14px] w-[14px] shrink-0 items-center justify-center [&>svg]:block">
        {EDIT_MODE_LABELS[edit.edit_mode]
          ? <CreationDetailEditIcon label={operationLabel} size={14} />
          : <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M3 10v3h3l7-7-3-3-7 7ZM8.5 4.5l3 3" /></svg>}
      </span>}<span className="block truncate leading-[20px]" title={tag}>{tag}</span>
    </span>)}
  </div>;
}
