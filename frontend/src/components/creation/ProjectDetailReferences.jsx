import StoryboardMediaPreview from '../storyboard/StoryboardMediaPreview';

const roleNames = { character: '角色', scene: '场景', prop: '道具', reference_image: '参考图' };

/** 项目详情的引用素材；保留原始类型与预览信息。 */
export default function ProjectDetailReferences({ title = '参考图', items = [] }) {
  if (!items.length) return null;
  return <section className="flex flex-col gap-[12px] px-[20px] pb-[8px] pt-[16px]">
    <span className="text-white/40" style={{ fontSize: '14px', lineHeight: '20px' }}>{title}</span>
    <div className="grid grid-cols-4 gap-[8px]">{items.map((item, index) => {
      const media = typeof item === 'string' ? { url: item } : { ...item, url: item.url || item.fileUrl || item.file_url };
      const label = media.role ? [roleNames[media.role], media.name].filter(Boolean).join(' · ') : '';
      const audio = (media.mediaType || media.media_type) === 'audio';
      return <div key={media.id || index} className="relative aspect-square overflow-hidden rounded-[4px] bg-white-5">
        {!media.previewUnavailable && (audio
          ? <div className="flex h-full items-center justify-center text-white/60" aria-label="参考音频">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 10v4m4-8v12m4-15v18m4-15v12m4-8v4" /></svg>
          </div>
          : <StoryboardMediaPreview retryOnError={false} media={media} alt={label || title} />)}
        {label && <span className="absolute inset-x-0 bottom-0 truncate bg-black/60 px-[4px] text-[12px] leading-[18px] text-white/90" title={label}>{label}</span>}
      </div>;
    })}</div>
  </section>;
}
