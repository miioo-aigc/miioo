import { normalizeVoiceGender } from '../../api/voices.js';

export function normalizeOfficialVoice(voice) {
  const voiceId = voice.voiceRef || voice.voice_id || voice.voiceId || voice.id;
  const rawTags = Array.isArray(voice.tags) ? voice.tags.filter(Boolean) : [];
  const genderTag = rawTags.find(tag => typeof tag === 'string' && /^famale$/i.test(tag.trim()));
  const gender = normalizeVoiceGender(voice.gender) || normalizeVoiceGender(genderTag) || "";
  const tags = [...new Set(rawTags.map(tag => {
    if (typeof tag !== 'string' || !/^(?:famale|female)$/i.test(tag.trim())) return tag;
    return normalizeVoiceGender(tag);
  }))];

  return {
    id: voiceId,
    name: voice.display_name || voice.displayName || voice.name || "未命名音色",
    mood: voice.style || "官方系统音色",
    tags,
    description: voice.description || "暂无音色描述",
    language: voice.language || "",
    accent: voice.accent || "",
    gender,
    ageGroup: voice.age_group || voice.ageGroup || "",
    audioUrl: voice.preview_url || voice.previewUrl || (!voice.is_custom ? voice.source_audio_url || voice.sourceAudioUrl : undefined),
    previewAssetId: voice.preview_asset_id || voice.previewAssetId || null,
    sortOrder: Number(voice.sort_order ?? voice.sortOrder ?? 0),
    source: voice.source_label || voice.sourceLabel || voice.source || voice.provider || voice.provider_name || "MiniMax 官方音色库",
    isFavorite: Boolean(voice.is_favorite ?? voice.isFavorite),
    supportsFavorite: voice.supports_favorite ?? voice.supportsFavorite ?? false,
    cloneStatus: voice.clone_status,
    unavailable: voice.supports_generate === false || (voice.is_custom && voice.clone_status !== 'ready'),
  };
}

export function getUniqueValues(voices, getValue) {
  return [...new Set(voices.flatMap((voice) => {
    const value = getValue(voice);
    return Array.isArray(value) ? value : [value];
  }).filter(Boolean))].sort((first, second) => String(first).localeCompare(String(second), "zh-CN"));
}
