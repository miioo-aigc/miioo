/** Loaded page length is never the server account total. Existing sessions remain usable. */
export function conversationCapacityReason(total, activeSessionId) {
  if (activeSessionId) return '';
  return Number.isInteger(total) && total >= 100 ? '会话已达100个上限，请删除不需要的会话，或选择已有会话继续创作' : '';
}
