/** Accepted edits keep their request identity and are read again without resubmission. */
export const EMPTY_CONVERSATION_VIDEO_EDIT = Object.freeze({ busy: false, active: false, result: null, error: '', pending: null });
export function createVideoEditAction(store, transport, onChanged, { wait = ms => new Promise(resolve => setTimeout(resolve, ms)), requestId = () => crypto.randomUUID(), journal } = {}) {
  const tasks = new Map();
  const listeners = new Set();
  const keyOf = (destination, mode) => JSON.stringify([store.getState().ownerId, store.getState().epoch, destination, mode]);
  function patch(task, values) { task.state = { ...task.state, ...values }; listeners.forEach(listener => listener()); }
  function check(account, destination) {
    const now = store.getState();
    if (now.ownerId !== account.ownerId || now.epoch !== account.epoch) throw new Error('账号已变化，请重新打开');
    if (now.deletedSessions[destination.sessionId]) throw new Error('此会话已删除');
  }
  function validate(receipt, destination, task) {
    const turn = receipt?.turn;
    const type = task.options.mode === 'frame_extract' ? 'image' : 'video';
    if (!turn?.id || turn.id === destination.turnId || turn.sessionId !== destination.sessionId
      || !Number.isFinite(turn.sequence) || !Number.isFinite(turn.revision)
      || turn.edit_type !== 'video_edit' || turn.edit_mode !== task.options.mode
      || !Array.isArray(turn.cards) || turn.cards.length !== 1 || !turn.cards[0].id
      || turn.cards[0].type !== type || !['loading', 'done', 'error'].includes(turn.cards[0].status)
      || (task.turnId && task.turnId !== turn.id) || (task.taskId && receipt.taskId !== task.taskId)) throw new Error('视频编辑回执归属或结果无效');
    const card = turn.cards[0];
    const url = type === 'image' ? card.originalUrl || card.imageUrl : card.videoUrl;
    if ((card.status === 'loading' && !receipt.taskId) || (card.status === 'done' && !url)) throw new Error('视频编辑回执缺少任务编号或媒体地址');
    if (task.revision != null && turn.revision < task.revision) throw new Error('视频编辑回执版本倒退，请继续读取原任务');
    return { turn, card, url };
  }
  async function execute(task, source, destination, onStarted) {
    const account = task.account;
    patch(task, { busy: true, error: '', result: null });
    try {
      check(account, destination);
      let receipt;
      if (!task.taskId) {
        if (typeof transport?.editVideo !== 'function') throw new Error('会话视频编辑接口尚未接入');
        receipt = await transport.editVideo({ source, destination, options: task.options });
      }
      for (;;) {
        check(account, destination);
        if (!receipt) {
          if (typeof transport?.getVideoEdit !== 'function') throw new Error('视频编辑状态读取接口尚未接入');
          receipt = await transport.getVideoEdit({ destination, taskId: task.taskId, requestId: task.options.requestId });
          check(account, destination);
        }
        // Retain an acknowledged task even when its snapshot is malformed: retry reads it.
        if (!task.taskId && typeof receipt?.taskId === 'string' && receipt.taskId) {
          task.taskId = receipt.taskId;
          journal?.save('editVideo', destination, task.options.mode, task.options.requestId, task.taskId);
        }
        const { turn, card, url } = validate(receipt, destination, task);
        if (!store.applyTurnSnapshot(turn, { ownerId: account.ownerId, epoch: account.epoch, sessionId: destination.sessionId })) throw new Error('视频结果归属已变化');
        task.turnId = turn.id;
        task.revision = turn.revision;
        task.taskId = receipt.taskId || task.taskId;
        if (card.status === 'loading') journal?.save('editVideo', destination, task.options.mode, task.options.requestId, task.taskId);
        else journal?.remove('editVideo', destination, task.options.mode);
        patch(task, { active: true, pending: card.status === 'loading' ? { accepted: true, taskId: task.taskId } : null });
        onChanged?.(destination.sessionId);
        if (!task.started) { task.started = true; onStarted?.(); }
        if (card.status === 'error') { task.terminal = true; throw new Error(card.error || turn.error || '视频编辑失败'); }
        if (card.status === 'done') {
          task.terminal = true;
          const result = { ...card, asset_id: card.asset_id || card.backendId || card.id,
            ...(card.type === 'image' ? { original_url: url } : { video_url: url }) };
          patch(task, { result, pending: null });
          return result;
        }
        receipt = null;
        await wait(2000);
      }
    } catch (error) {
      if (error.rejected && !task.taskId) task.terminal = true;
      patch(task, { error: error.message || '视频编辑失败，请重试', pending: task.terminal ? null : {
        accepted: Boolean(task.taskId), requestId: task.options.requestId, uncertain: !task.taskId,
      } });
      throw error;
    } finally { patch(task, { busy: false }); }
  }
  const action = (source, destination, options, onStarted) => {
    const account = store.getState();
    check(account, destination);
    const slot = account.turns[destination.sessionId]?.[destination.turnId]?.cards?.[destination.slotIndex];
    if (!slot || slot.id !== destination.outputId || slot.type !== 'video' || slot.status !== 'done') throw new Error('源视频已变化，请重新打开');
    const key = keyOf(destination, options.mode);
    let task = tasks.get(key);
    if (task?.promise) return task.promise;
    if (!task || task.terminal) {
      if (!['trim', 'frame_extract', 'upscale', 'subtitle_remove'].includes(options.mode)) throw new Error('视频编辑类型无效');
      const { mode, start_time, end_time, timestamp, resolution, region, duration } = options;
      const previous = journal?.read('editVideo', destination, mode);
      task = { account: { ownerId: account.ownerId, epoch: account.epoch },
        options: { mode, start_time, end_time, timestamp, resolution, region: region ? { ...region } : undefined, duration, requestId: previous?.requestId || requestId() }, state: EMPTY_CONVERSATION_VIDEO_EDIT };
      tasks.set(key, task);
    }
    task.promise = execute(task, slot, destination, onStarted).finally(() => { task.promise = null; });
    return task.promise;
  };
  action.getSnapshot = (destination, mode) => tasks.get(keyOf(destination, mode))?.state || EMPTY_CONVERSATION_VIDEO_EDIT;
  action.subscribe = listener => { listeners.add(listener); return () => listeners.delete(listener); };
  return action;
}
