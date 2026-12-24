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

export function clipSources(nodes, node) {
  const byId = new Map(nodes.map(n => [n.id, n]));
  return (node.data.referenceInputs || []).flatMap(input => {
    const source = byId.get(input.sourceId);
    if (!source) return [];
    const { asset, content, label } = source.data;
    const type = source.type === 'text' ? 'subtitle' : source.type;
    const key = type === 'subtitle' ? content : asset?.asset_id || asset?.liveMaterialAssetId;
    const width = asset?.width || asset?.metadata?.width;
    const height = asset?.height || asset?.metadata?.height;
    return [{ ...input, type, key: key || null, name: label, asset,
      ratio: width > 0 && height > 0 ? `${width}:${height}` : asset?.ratio,
      duration: type === 'image' ? 3 : Number(asset?.duration || asset?.metadata?.duration) || 3 }];
  });
}

export function clipSegment(source, project) {
  const { sourceId, type, duration, key, ratio } = source;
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
  const keys = sources.map(({ sourceId, key }) => ({ sourceId, key }));
  const ratio = old.aspectRatio || sources.find(s => s.key && ['video','image'].includes(s.type) && s.ratio)?.ratio;
  if (n.data.clip && ratio === old.aspectRatio && keys.length === (n.data.referenceInputs || []).length &&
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
  const clip = { ...old, aspectRatio: ratio, sources: keys, segments: timedSegments(next, old.trackSettings, affected) };
  return { ...n, data: { ...n.data, clip, referenceInputs: (n.data.referenceInputs || []).filter(i => current.has(i.sourceId)) } };
}

export function syncClips(nodes) {
  if (!nodes.some(n => n.type === 'clip')) return nodes;
  return nodes.map(n => n.type === 'clip' ? reconcile(nodes,n) : n);
}
