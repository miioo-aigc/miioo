/** 2.5编辑器视图与Mio草稿契约双向转换；不存签名URL。 */
const trackKinds = { V: 'video', A: 'audio', S: 'subtitle' };
function trackIndex(track) {
  const match = /^([VAS])([1-6])$/.exec(track || '');
  if (!match) throw new Error('轨道编号超出支持范围');
  return Number(match[2]) - 1;
}
function canvasSize(resolution, ratio) {
  const short = { '720p': 720, '1080p': 1080, '4k': 2160 }[resolution] || 1080;
  const [w,h] = String(ratio || '16:9').split(':').map(Number);
  if (!(w > 0 && h > 0)) throw new Error('当前画幅无法准确换算构图，请先选择固定画幅');
  const even = value => Math.round(value / 2) * 2;
  return w >= h ? { width: even(short * w / h), height: short } : { width: short, height: even(short * h / w) };
}
function color(value, opacity = 100) {
  return value ? value.slice(0,7) + Math.round(opacity / 100 * 255).toString(16).padStart(2,'0') : undefined;
}
export function subtitleToV1(style = {}) {
  return { fontFamily: style.fontFamily, fontSize: style.fontSize,
    color: color(style.color, style.textOpacity ?? 100), outlineColor: color(style.outlineColor, style.outlineOpacity ?? 100),
    background: color(style.background, style.backgroundOn ? style.backgroundOpacity ?? 100 : 0),
    outline: style.outline ?? 0, outlineOn: style.outlineOn ?? true,
    positionX: style.x ?? 50, positionY: style.y ?? 90, textAlign: style.align || 'center' };
}
export function subtitleFromV1(style = {}) {
  const opacity = value => value?.length === 9 ? Math.round(parseInt(value.slice(7),16) / 255 * 100) : 100;
  const result = { ...style, color: style.color?.slice(0,7), outlineColor: style.outlineColor?.slice(0,7),
    background: style.background?.slice(0,7), textOpacity: opacity(style.color), outlineOpacity: opacity(style.outlineColor),
    backgroundOpacity: opacity(style.background), backgroundOn: Boolean(style.background && opacity(style.background) > 0),
    x: style.positionX ?? 50, y: style.positionY ?? 90, align: style.textAlign || 'center' };
  return Object.fromEntries(Object.entries(result).filter(([,value])=>value !== undefined));
}
function transformToV1(value, resolution, ratio) {
  if (!value || value.mode !== 'manual') return { x:0, y:0, scale:1, rotation:0, fit:value?.mode === 'cover' ? 'cover' : 'contain' };
  const c = canvasSize(resolution, ratio);
  return { x:(value.center_x - 0.5)*c.width, y:(value.center_y - 0.5)*c.height,
    width:value.width*c.width, height:value.height*c.height, scale:1, rotation:0, fit:'manual' };
}
function transformFromV1(value, resolution, ratio) {
  if (!value || value.fit !== 'manual') return { version:1, mode:value?.fit === 'cover' ? 'cover' : 'legacy_contain' };
  const c = canvasSize(resolution, ratio);
  return { version:1, mode:'manual', center_x:0.5 + value.x/c.width, center_y:0.5 + value.y/c.height,
    width:value.width/c.width, height:value.height/c.height };
}
export function compositionFieldsToV1(opts, previous = {}) {
  const fields = {};
  for (const key of ['name','resolution','aspectRatio','libraryAssetIds']) if (Object.hasOwn(opts,key)) fields[key] = opts[key];
  const resolution = opts.resolution || previous.resolution;
  const ratio = opts.aspectRatio || previous.aspectRatio;
  if (opts.timeline) fields.timeline = opts.timeline.map(item => ({
    kind:item.type, track:trackIndex(item.track), startSeconds:item.start, durationSeconds:item.duration,
    ...(item.type === 'subtitle' ? { text:item.text, style:subtitleToV1(item.style) } : { assetId:item.clip_id, sourceStartSeconds:item.offset ?? 0,
      ...(item.speed != null ? { speed:item.speed } : {}), ...(item.volume != null ? { volume:item.volume } : {}),
      ...(item.has_audio != null ? { hasAudio:item.has_audio } : {}),
      ...(item.type === 'audio' && item.useSourceEnd === true ? { useSourceEnd:true } : {}),
      ...(item.visual_transform ? { visualTransform:transformToV1(item.visual_transform,resolution,ratio) } : {}) }),
    ...(item.hidden != null ? { hidden:item.hidden } : {}), ...(item.muted != null ? { muted:item.muted } : {}),
  }));
  if (opts.trackSettings) fields.trackSettings = Object.entries(opts.trackSettings).map(([track, value]) => ({
    kind:trackKinds[track[0]], index:trackIndex(track),
    ...Object.fromEntries(['hidden','locked','volume','isMain','excludeGaps'].filter(key=>value[key] != null).map(key=>[key,value[key]])),
  }));
  if (Object.hasOwn(opts,'subtitleStyle')) fields.subtitleStyle = opts.subtitleStyle ? subtitleToV1(opts.subtitleStyle) : null;
  return fields;
}
export function compositionFromV1(raw) {
  return { ...raw, timeline:(raw.timeline || []).map(item => ({
    type:item.kind, clip_id:item.assetId, track:({audio:'A',subtitle:'S'}[item.kind] || 'V')+(item.track+1),
    start:item.startSeconds, duration:item.durationSeconds, offset:item.sourceStartSeconds ?? 0,
    ...(item.kind === 'subtitle' ? { text:item.text, style:subtitleFromV1({ ...raw.subtitleStyle, ...item.style }) } : {}),
    speed:item.speed, volume:item.volume, has_audio:item.hasAudio,
    ...(item.kind === 'audio' && item.useSourceEnd === true ? { useSourceEnd:true } : {}), hidden:item.hidden, muted:item.muted,
    ...(item.visualTransform ? { visual_transform:transformFromV1(item.visualTransform,raw.resolution,raw.aspectRatio) } : {}),
  })), trackSettings:Object.fromEntries((raw.trackSettings || []).map(item => [({video:'V',audio:'A',subtitle:'S'}[item.kind])+(item.index+1),
    Object.fromEntries(['hidden','locked','volume','isMain','excludeGaps'].filter(key=>item[key] != null).map(key=>[key,item[key]]))])),
    subtitleStyle:raw.subtitleStyle ? subtitleFromV1(raw.subtitleStyle) : null };
}
