/** 创作与画布共用效果器映射；上游目前只接收最后选中的一个环境效果。 */
export function buildDubbingVoiceModify(effects) {
  const values = { echo: 'spacious_echo', hall: 'auditorium_echo', telephone: 'lofi_telephone', electronic: 'robotic' };
  const result = {};
  for (const [source, target] of [['brightness', 'pitch'], ['softness', 'intensity'], ['clarity', 'timbre']]) {
    const value = Number(effects?.toneValues?.[source]);
    if (Number.isFinite(value) && value !== 0) result[target] = Math.max(-100, Math.min(100, value));
  }
  const sound = values[effects?.selectedEffects?.at(-1)];
  if (sound) result.sound_effects = sound;
  return Object.keys(result).length ? result : undefined;
}
