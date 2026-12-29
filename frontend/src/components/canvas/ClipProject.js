// 后端按 UTF-16 码元计算文本版本，不能改成按字节或码点遍历。
export function clipTextKey(text) {
  if (!text) return null;
  let hash = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++) {
    hash = BigInt.asUintN(64, (hash ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n);
  }
  return hash.toString(16).padStart(16, '0');
}

function pick(value, fields) {
  return Object.fromEntries(fields.filter(key => value?.[key] != null).map(key => [key, value[key]]));
}

export function serializeCanvasTransform(transform) {
  const { mode, center_x, center_y, width, height } = transform;
  const base = pick(transform, ['version', 'mode']);
  if (mode !== 'manual') return base;
  // 居中铺满时，素材的长边可能超出画布。手动尺寸不能超过 1。
  if (center_x === 0.5 && center_y === 0.5 &&
      ((width === 1 && height > 1) || (height === 1 && width > 1))) {
    return { ...base, mode: 'cover' };
  }
  return { ...base, center_x, center_y, width, height };
}

export function serializeClip(project = {}) {
  const tracks = Object.entries(project.trackSettings || {}).map(([id, settings]) =>
    [id, pick(settings, ['volume','locked','hidden','excludeGaps','isMain'])]);
  const segments = (project.segments || []).map(segment => {
    const common = pick(segment, ['id','type','track','start','duration','offset','hidden','muted']);
    common.sourceId = segment.sourceId ?? null;
    if (segment.duration < 0.001 || segment.start + segment.duration > 3600) throw new Error('剪辑片段时长无效或时间线超过一小时');
    if (segment.type === 'subtitle') {
      if (!segment.text?.trim() || segment.text.length > 4096) throw new Error('字幕不能为空或超过4096个字符');
      common.text = segment.text;
      if (segment.style) common.style = pick(segment.style, ['fontFamily','fontSize','color','outlineColor','background','outline','textOpacity','outlineOpacity','backgroundOpacity','backgroundOn','align','x','y']);
    } else {
      Object.assign(common, pick(segment, ['speed','volume', ...(segment.type === 'audio' ? ['useSourceEnd'] : ['hasAudio'])]));
      if (segment.type !== 'video') delete common.hasAudio;
      if (segment.type !== 'audio' && segment.visualTransform) common.visualTransform = serializeCanvasTransform(segment.visualTransform);
    }
    return common;
  });
  return { ...pick(project, ['aspectRatio','resolution','mainTracks']),
    sources: (project.sources || []).map(({sourceId,key}) => ({sourceId,key:key ?? null})), segments,
    ...(project.trackSettings ? {trackSettings:Object.fromEntries(tracks)} : {}) };
}

export function canLinkClip(nodes, { source, target }) {
  return nodes.some(n => n.id === target && n.type === 'clip') &&
    nodes.some(n => n.id === source && ['text','image','video','audio'].includes(n.type));
}

export function linkClip(nodes, connection, manual = false) {
  if (!canLinkClip(nodes, connection)) return nodes;
  const { source, target } = connection;
  return nodes.map(n => {
    if (n.id !== target) return n;
    const inputs = n.data.referenceInputs || [];
    if (inputs.some(i => i.sourceId === source)) return n;
    const slot = (inputs.at(-1)?.slot ?? -1) + 1;
    return { ...n, data: { ...n.data, referenceInputs: [...inputs, { sourceId: source, slot, manual }] } };
  });
}

export function mediaSeconds(asset) {
  for (const data of [asset, asset?.metadata]) {
    for (const value of [Number(data?.duration_ms)/1000, Number(data?.durationMs)/1000, Number(data?.durationSeconds), Number(data?.duration_seconds), Number(data?.duration)]) {
      if (Number.isFinite(value) && value >= 0.001) return value;
    }
  }
  return null;
}

export function restoreClipLengths(segments, sources, settings = {}) {
  const lengths = new Map(sources.map(s => [s.sourceId,s.duration]));
  const shifts = new Map(), updates = new Map(), changed = [];
  for (const s of [...segments].sort((a,b)=>a.start-b.start)) {
    if (settings[s.track]?.locked) continue;
    const shift = shifts.get(s.track) || 0;
    const full = lengths.get(s.sourceId);
    const eligible = ['video','audio'].includes(s.type) && s.duration === 3 && !s.offset && (s.speed ?? 1) === 1 && full > 0 && full !== 3;
    if (!shift && !eligible) continue;
    const next = {...s,start:Math.max(0,s.start+shift)};
    if (eligible) {
      next.duration = next.sourceDuration = full;
      shifts.set(s.track,shift+full-s.duration);
      changed.push(next);
    }
    if (next.start+next.duration > 3600) throw new Error('恢复后时间线超过一小时，请先调整片段');
    updates.set(s,next);
  }
  return {changed,segments:segments.map(s=>updates.get(s)||s)};
}

export function clipSources(nodes, node) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  return (node.data.referenceInputs || []).flatMap(input => {
    const source = byId.get(input.sourceId);
    if (!source) return [];
    const { asset, content, label } = source.data;
    const type = source.type === 'text' ? 'subtitle' : source.type;
    const key = type === 'subtitle' ? clipTextKey(content) : asset?.asset_id || asset?.liveMaterialAssetId;
    const width = asset?.width || asset?.metadata?.width;
    const height = asset?.height || asset?.metadata?.height;
    return [{ ...input, type, key: key || null, text: content, name: label, asset,
      ratio: width > 0 && height > 0 ? `${width}:${height}` : asset?.ratio,
      duration: type === 'image' ? 3 : mediaSeconds(asset) }];
  });
}

export function clipSegment(source, project) {
  const { sourceId, type, duration, key, ratio } = source;
  if (!(duration > 0)) throw new Error('尚未获取素材时长');
  const lane = type === 'audio' ? 'A' : 'V';
  return { id: crypto.randomUUID(), sourceId, type, assetId: key, duration, offset: 0, speed: 1,
    track: project.mainTracks?.[lane] || `${lane}1`, sourceAspectRatio: ratio || null,
    sourceDuration: type === 'image' ? null : duration };
}

export function timedSegments(segments, settings = {}, compact = new Set()) {
  const cursors = new Map();
  return segments.map(s => {
    const cursor = cursors.get(s.track) || 0;
    const start = compact.has(s.track) && settings[s.track]?.excludeGaps ? cursor : Math.max(cursor, Number(s.start) || 0);
    cursors.set(s.track, start + s.duration);
    return s.start === start ? s : { ...s, start };
  });
}

function reconcile(nodes, n) {
  const sources = clipSources(nodes, n);
  const old = n.data.clip || { segments: [], sources: [], trackSettings: { V1: { excludeGaps: true }, A1: {}, S1: {} } };
  // 首次自动上轨等到时长就绪，保持连接顺序。已保存片段不能因元数据延迟被清空。
  const previous = new Map(old.sources.map(s=>[s.sourceId,s.key]));
  const waiting = new Set();
  for (const src of sources) {
    const lastKey = previous.get(src.sourceId);
    if (!src.key || src.type === 'subtitle' || lastKey === src.key) continue;
    const lane = src.type === 'audio' ? 'A' : 'V';
    if (!src.manual && !lastKey && (!src.duration || waiting.has(lane))) {
      waiting.add(lane);
      src.key = null;
    } else if (lastKey && !src.duration && old.segments.some(s=>s.sourceId===src.sourceId)) {
      src.key = lastKey;
    }
  }
  const keys = sources.map(({ sourceId, key }) => ({ sourceId, key }));
  if (n.data.clip && keys.length === (n.data.referenceInputs || []).length &&
    keys.length === old.sources.length && keys.every((k,i) => k.sourceId === old.sources[i].sourceId && k.key === old.sources[i].key)) return n;
  const segments = timedSegments(old.segments);
  const affected = new Set();
  const current = new Map(sources.map(s => [s.sourceId, s]));
  const before = new Map(old.sources.map(s => [s.sourceId, s.key]));
  const replaced = new Set();
  const earliest = new Map();
  for (const s of segments) {
    if (!earliest.has(s.sourceId) || earliest.get(s.sourceId).start > s.start) earliest.set(s.sourceId,s);
  }
  const next = segments.flatMap(s => {
    if (!s.sourceId) return [s];
    const src = current.get(s.sourceId);
    if (src && before.get(s.sourceId) === src.key) return [s];
    if (!src?.key || src.type === 'subtitle' || earliest.get(s.sourceId) !== s) {
      affected.add(s.track);
      return [];
    }
    replaced.add(src.sourceId);
    return [{ ...clipSegment(src, old), track:s.track, start: s.start }];
  });
  for (const src of sources) {
    if (!src.manual && src.key && !before.get(src.sourceId) && src.type !== 'subtitle' && !replaced.has(src.sourceId)) next.push(clipSegment(src, old));
  }
  for (const id of replaced) affected.delete(earliest.get(id).track);
  const clip = { ...old, sources: keys, segments: timedSegments(next, old.trackSettings, affected) };
  return { ...n, data: { ...n.data, clip, referenceInputs: (n.data.referenceInputs || []).filter(i => current.has(i.sourceId)) } };
}

export function syncClips(nodes) {
  if (!nodes.some(n => n.type === 'clip')) return nodes;
  return nodes.map(n => n.type === 'clip' ? reconcile(nodes,n) : n);
}
