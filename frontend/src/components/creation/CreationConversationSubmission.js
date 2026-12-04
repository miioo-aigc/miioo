/** Keep callback functions and local revision metadata out of the transport snapshot. */
export function conversationSubmission(payload, { sessionKey, sessionId, submissions, requestId }) {
  if (Object.values(submissions).some((item) => item.sessionKey === sessionKey && ['submitting', 'unknown'].includes(item.state))) throw new Error('此对话有待确认的提交，请先查询原请求');
  if (!payload.submittedRevision) throw new Error('草稿尚未就绪，请稍后重试');
  const input = { ...payload };
  delete input.onFail; delete input.onCancel; delete input.submittedRevision;
  return { requestId, sessionKey, sessionId, mediaType: input.genType, input,
    draftContext: { sessionKey, revision: payload.submittedRevision } };
}

/** Called only after storage migration; selection remains with the user's current scope. */
export function applySubmissionAcceptance({ ticket, receipt, submission, sessionKey, genType, acceptEditor, promote }) {
  if (ticket.sessionKey !== sessionKey) return false;
  if (ticket.mediaType === genType) acceptEditor?.(submission?.draftContext?.revision);
  if (!ticket.sessionId) promote(receipt.session.id);
  return true;
}
