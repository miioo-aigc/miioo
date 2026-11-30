/** 音色列表专用内存假数据；仅在显式 mock 开关和开发环境同时开启时使用。 */
export const customVoicePreviewEnabled = import.meta.env.DEV
  && import.meta.env.VITE_USE_MOCK === 'true'
  && import.meta.env.VITE_CUSTOM_VOICE_PREVIEW === 'true';

const examples = [
  ['温暖叙事男声', ['影视配音', '沉稳独白'], '声音温暖、自然，适合故事旁白与人物独白。', 'ready', true],
  ['清透电台女声', ['电台播音', '晚安电台'], '轻柔舒缓，适合夜间电台。', 'ready', false],
  ['这是一个用于验证长名称截断的自定义音色名称', ['十二个字的自定义标签测试用', '广告营销', '智能客服', '影视配音'], '这是一段较长的备注，用于验证音色卡片在文字较多时的布局、横向滚动和删除按钮是否互相遮挡。', 'ready', false],
  ['正在生成的音色', ['影视配音'], '验证生成中的状态，不会自动模拟成功。', 'pending', false],
  ['生成失败的音色', ['智能客服'], '验证生成失败状态和删除操作。', 'failed', false],
  ['没有标签和备注', [], '', 'ready', false],
];
let voices = examples.map(([name, tags, description, clone_status, is_favorite], index) => ({
  id: `preview-custom-voice-${index + 1}`,
  voice_id: `preview-custom-voice-${index + 1}`,
  name, tags, description, clone_status, is_favorite,
  provider: 'minimax', is_custom: true, is_enabled: true, supports_favorite: true,
  supports_generate: clone_status === 'ready', preview_url: null,
  gender: null, age_group: null, language: '中文', style: null, emotions: null,
}));

export function getCustomVoicePreview() {
  return voices.map((voice) => ({ ...voice, tags: [...voice.tags] }));
}

export function updateCustomVoicePreview(id, favorite) {
  if (!customVoicePreviewEnabled) throw new Error('测试音色不可用于真实接口');
  if (favorite === undefined) voices = voices.filter((voice) => voice.voice_id !== id);
  else voices = voices.map((voice) => voice.voice_id === id ? { ...voice, is_favorite: favorite } : voice);
  return { success: true };
}
