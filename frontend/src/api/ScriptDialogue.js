import { requestJson, authFetchStream, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { apiListModels } from './config.js';
import { modelFailureMessage } from '../utils/ProviderModelMessages.js';
const root = id => '/api/v1/conversations/' + encodeURIComponent(id);
const script = id => '/api/v1/drama-projects/' + encodeURIComponent(id) + '/script';
const terminal = new Set(['completed', 'cancelled', 'failed', 'unknown']);
async function dialogueModel(value) {
  const models = await apiListModels({ category: 'chat', availableOnly: true, fresh: true });
  const matches = models.filter(item => item.modelRef === value || item.model_id === value || item.id === value);
  if (matches.length !== 1 || !matches[0].modelRef) throw new Error('所选剧本模型不可用或身份不明确，请重新选择');
  return matches[0].modelRef;
}
export async function readScriptHistory(conversationId, { signal } = {}) {
  const items = []; let afterSeq = -1;
  for (;;) {
    const page = await requestJson(root(conversationId) + '/history?' + new URLSearchParams({ afterSeq, limit: 100 }), { signal });
    if (!Array.isArray(page?.items)) throw new Error('剧本对话历史响应异常');
    items.push(...page.items);
    if (!page.hasMore) break;
    if (!Number.isSafeInteger(page.nextAfterSeq) || page.nextAfterSeq <= afterSeq) throw new Error('剧本历史游标未推进');
    afterSeq = page.nextAfterSeq;
  }
  return items.filter(item => ['user', 'assistant'].includes(item.role)).map(item => ({
    id: conversationId + ':' + item.seq, role: item.role, content: item.text, sequence_no: item.seq,
    status: item.interrupted ? 'interrupted' : 'completed',
  }));
}
export async function stopScriptDialogue(projectId) {
  const workspace = await requestJson(script(projectId));
  if (!workspace.conversationId) return { status: 'interrupted' };
  const response = await requestJson(root(workspace.conversationId) + '/cancel', { method: 'POST', body: {} });
  if (!response.requested) return { status: 'interrupted' };
  for (let attempt = 0; attempt < 40; attempt++) {
    const receipt = await requestJson(root(workspace.conversationId) + '/requests/' + encodeURIComponent(response.requestId));
    if (terminal.has(receipt.status)) {
      if (receipt.status === 'unknown') throw new Error('原对话结果尚未确认，请稍后查询');
      return { status: 'interrupted', receipt };
    }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error('停止尚未确认，请稍后重试');
}
/** 先订阅再发消息；断流查原回执，绝不创建替代轮次。 */
export async function streamScriptDialogue(projectId, input, { onChunk, onEvent, signal } = {}) {
  const generation = getAuthSessionGeneration();
  const check = () => { signal?.throwIfAborted(); assertAuthSessionGeneration(generation); };
  check();
  return runProjectWrite('script-dialogue:' + projectId, { message: input.message, model: input.model,
    episodeCount: input.episode_count, duration: input.episode_duration_seconds }, async (record, save) => {
    if (!record.conversationId) {
      const binding = await requestJson(script(projectId) + '/dialogue', { method: 'POST', body: input.model ? { modelRef: await dialogueModel(input.model) } : {}, signal });
      if (!binding?.conversationId) throw new Error('剧本会话绑定响应异常');
      record.conversationId = binding.conversationId; save();
    }
    if (input.model && !record.accepted) {
      await requestJson(root(record.conversationId) + '/model', { method: 'PUT', body: { modelRef: await dialogueModel(input.model) }, signal });
    }
    const workspace = await requestJson(script(projectId), { signal });
    if (record.baseRevision === undefined) { record.baseRevision = workspace.revision; save(); }
    const conversationId = record.conversationId;
    const controller = new AbortController();
    const abort = () => controller.abort(signal?.reason);
    signal?.addEventListener('abort', abort, { once: true });
    let text = '', streamError = null;
    let streamReady; const ready = new Promise(resolve => { streamReady = resolve; });
    const consume = (async () => {
      const response = await authFetchStream(root(conversationId) + '/events', { signal: controller.signal, headers: { Accept: 'text/event-stream' } });
      if (!response.ok) throw new Error('剧本实时连接失败');
      streamReady();
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
      try {
        for (;;) {
          const chunk = await reader.read(); if (chunk.done) break;
          buffer += decoder.decode(chunk.value, { stream: true });
          const blocks = buffer.replaceAll(String.fromCharCode(13), '').split(String.fromCharCode(10, 10)); buffer = blocks.pop() || '';
          for (const block of blocks) {
            const data = block.split(String.fromCharCode(10)).filter(line => line.startsWith('data:')).map(line => line.slice(5).trimStart()).join(String.fromCharCode(10));
            if (!data) continue;
            const event = JSON.parse(data);
            if (event.requestId !== record.requestId) continue;
            check();
            if (event.type === 'text') { text += event.text || ''; onChunk?.(text); }
            onEvent?.(event);
          }
        }
      } finally { reader.releaseLock(); }
    })().catch(error => { streamError = error; streamReady(); });
    try {
      await ready; check();
      if (streamError) throw streamError;
      if (record.historySeq === undefined) {
        const history = await readScriptHistory(conversationId, { signal });
        record.historySeq = history.at(-1)?.sequence_no ?? -1; save();
      }
      const textInput = '【目标集数：' + (input.episode_count ?? '自动') + '集；单集时长：' + (input.episode_duration_seconds ?? '自动') + '秒】' + String.fromCharCode(10) + input.message;
      let receipt;
      if (record.accepted) receipt = await requestJson(root(conversationId) + '/requests/' + record.requestId, { signal });
      else {
        receipt = await requestJson(root(conversationId) + '/messages', { method: 'POST', body: { requestId: record.requestId, text: textInput }, signal });
        record.accepted = true; save();
      }
      const deadline = Date.now() + 10 * 60 * 1000;
      while (!terminal.has(receipt.status)) {
        if (Date.now() >= deadline) throw new Error('等待超时，原请求已保留，请稍后恢复');
        check();
        await new Promise(resolve => setTimeout(resolve, 1000));
        receipt = await requestJson(root(conversationId) + '/requests/' + record.requestId, { signal });
      }
      check();
      if (receipt.status !== 'completed') {
        const error = new Error(receipt.status === 'unknown' ? '剧本对话结果尚未确认，已保留原请求' : modelFailureMessage(receipt.errorMessage || receipt.error, '剧本对话未完成', receipt.errorCode));
        error.rawPayload = receipt;
        if (receipt.status !== 'unknown') error.status = 422;
        throw error;
      }
      if (record.adoptionRequestId === undefined) { record.adoptionRequestId = crypto.randomUUID(); save(); }
      const adopted = await requestJson(script(projectId) + '/adoptions', { method: 'POST', signal, body: {
        requestId: record.adoptionRequestId, baseRevision: record.baseRevision, conversationId, turnRequestId: record.requestId,
      } });
      check();
      const history = await readScriptHistory(conversationId, { signal });
      // 回执确认后用持久历史补齐断流文本；正文由采纳结果决定。
      const delivered = history.filter(item => item.role === 'assistant' && item.sequence_no > record.historySeq).map(item => item.content).join(String.fromCharCode(10));
      if (delivered) { text = delivered; onChunk?.(text); }
      onEvent?.({ type: 'adoption', turnRequestId: record.requestId, applied: adopted.applied, workspace: adopted, streamInterrupted: Boolean(streamError) });
      return text;
    } finally {
      controller.abort(); signal?.removeEventListener('abort', abort); await consume;
    }
  });
}

/** 刷新恢复只继续原记录；不会凭空创建新的模型轮次。 */
export function resumeScriptDialogue(projectId, callbacks) {
  const record = readProjectWrite('script-dialogue:' + projectId);
  if (!record?.conversationId || !record.fingerprint) return null;
  const input = JSON.parse(record.fingerprint);
  return streamScriptDialogue(projectId, { message: input.message, model: input.model,
    episode_count: input.episodeCount, episode_duration_seconds: input.duration }, callbacks);
}
