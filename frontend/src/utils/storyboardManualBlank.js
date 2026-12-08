export function isManualBlankPromptProtected(isManualBlank, formState, field = 'prompt') {
  if (!isManualBlank) return false;
  const editedField = field === 'frame_prompt' ? 'frame_prompt_user_edited' : 'prompt_user_edited';
  return formState?.[editedField] !== true;
}
