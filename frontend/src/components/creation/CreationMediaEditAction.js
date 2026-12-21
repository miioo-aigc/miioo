import { isGenerating } from '../../api/CreationConversationAdapter.js';
import { createEditJournal } from './CreationMediaEditJournal.js';
import { readEditCard } from './CreationConversationEditReceipt.js';

// 同一个来源、同一操作只允许一个未决请求。先完成直传，再记录可能计费的轮次请求。
export function createMediaEditAction({ ownerId, transport, storage, onChange, onResume, wait = () => new Promise(resolve => setTimeout(resolve, 3000)) }) {
  const journal = createEditJournal(ownerId, storage);
  const pending = new Map();

  async function run({ sessionId, source, options, isCurrent, onTurn }, operation) {
    const check = () => {
      if (!isCurrent()) throw new DOMException('账号、会话或素材已变化，请重新打开', 'AbortError');
    };
    check();
    const previous = journal.read(source, operation);
    const requestId = previous?.requestId || crypto.randomUUID();
    const target = { requestId, ...(sessionId && { sessionId }) };
    let receipt;
    try {
      if (previous) {
        onResume?.('正在查询上一次编辑，本次选择未提交');
        receipt = await transport.findSubmission(target);
        if (!receipt) throw new Error('原编辑请求尚未确认，请稍后继续查询');
      } else {
        const parameters = await transport.prepareEdit({ operation, options });
        check();
        if (journal.read(source, operation)) throw new Error('已有编辑请求待确认，请查询原请求');
        journal.save(source, operation, { requestId });
        receipt = await transport.submit({ ...target, kind: 'media.edit', input: { operation, source, parameters } });
      }
    } catch (error) {
      if (error.definitiveRejection) journal.remove(source, operation, requestId);
      throw error;
    }
    check();
    if (journal.read(source, operation)?.requestId !== requestId) throw new DOMException('该编辑请求已处理', 'AbortError');
    const { session } = receipt;
    let { turn } = receipt;
    if (receipt.requestId !== requestId || (sessionId ? session.id !== sessionId : session.sessionType !== 'daily_edit')) {
      throw new Error('编辑回执的请求或会话不匹配');
    }
    const identity = previous?.turnId ? previous : { requestId, sessionId: session.id, turnId: turn.id, taskId: turn.taskId, sequence: turn.sequence };
    let first = true;
    for (;;) {
      const card = readEditCard(turn, identity, source, operation);
      const active = isGenerating(card.status);
      if (first && (active || card.status === 'unknown')) journal.save(source, operation, identity);
      onTurn?.(turn);
      if (first || !active) onChange?.(session.id, card, turn.id);
      if (!active) {
        if (card.status === 'unknown') throw new Error('编辑结果待确认，请稍后查询原请求');
        journal.remove(source, operation, requestId);
        if (card.status !== 'ready') throw new Error(card.errorMessage || '编辑未完成，请查看会话中的结果');
        return card;
      }
      first = false;
      await wait();
      check();
      try {
        turn = await transport.getTurn(identity);
      } catch (error) {
        if (error.code === 'SESSION_DELETED') journal.remove(source, operation, requestId);
        throw error;
      }
      check();
    }
  }

  return args => {
    const { source, mediaType, options } = args;
    if (!ownerId || !source.assetId) return Promise.reject(new Error('缺少账号或来源资产'));
    const mode = mediaType === 'audio' ? options.mode.replace(/^audio_/, '') : options.mode;
    const operation = mediaType + '.' + mode;
    const key = JSON.stringify([source, operation]);
    if (pending.has(key)) onResume?.('上一次编辑仍在处理中，本次选择未提交');
    else pending.set(key, run(args, operation).finally(() => pending.delete(key)));
    return pending.get(key);
  };
}
