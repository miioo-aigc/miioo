/** 可选的删除时间信息，供媒体详情复用；非回收站入口不传值。 */
export default function DeletedTimeRow({ value, originalPath, createdText, createdLabel = 'AI 生成时间' }) {
  if (!value) return null;
  const date = new Date(value);
  const text = Number.isNaN(date.getTime()) ? '未知' : date.toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false });
  return <div className="flex shrink-0 flex-col gap-[12px] px-[20px] py-[16px] text-[12px]">
    {createdText && <div className="flex items-center gap-[4px]">
      <span className="flex-1 text-text-secondary">{createdLabel}</span>
      <span className="text-white/80">{createdText}</span>
    </div>}
    <div className="flex items-center gap-[4px] text-[14px]">
      <span className="flex-1 text-text-secondary">删除时间</span>
      <span className="text-white/80">{text}</span>
    </div>
    {originalPath && <div className="flex items-center gap-[4px] text-[14px]"><span className="flex-1 text-text-secondary">原位置</span><span className="min-w-0 max-w-[70%] break-words text-right text-white/80">{originalPath}</span></div>}
  </div>;
}
