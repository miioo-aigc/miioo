export function confirmationFromProject(data, previous) {
  const { script_confirmed: confirmed, script_confirmation_revision: revision } = data ?? {};
  if (confirmed === undefined && revision === undefined && previous?.revision == null) return null;
  if (typeof confirmed !== 'boolean' || !Number.isSafeInteger(revision) || revision < 0) {
    throw new Error('剧本确认状态不完整');
  }
  if (previous?.revision != null && (revision < previous.revision ||
    (revision === previous.revision && confirmed !== previous.confirmed))) {
    throw new Error('剧本确认版本冲突');
  }
  return { confirmed, revision };
}

// 旧版 false 既可能来自人工修改，也可能来自失败任务，不能直接当作用户意图。
export async function legacyConfirmation(intent, oldValue, unlocked, hasSubjects) {
  if (intent === 'modify') return false;
  if (intent === 'confirm' || oldValue === 'true' || unlocked.has('subject') || unlocked.has('storyboard')) return true;
  return hasSubjects();
}
