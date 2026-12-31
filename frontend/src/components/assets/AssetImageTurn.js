import { conversationDay } from '../creation/CreationConversationEntry.js';

// 只使用正式会话列表，首次受理后以服务端回执为准。查回不重新选会话。
export function assetImageTurn(api, item, current, now = () => new Date(), ownerId) {
  const reject = message => { throw Object.assign(new Error(message), { definitiveRejection: true }); };
  return {
    usesTurns: true,
    findAssetEdit: ({ requestId }) => api.findSubmission({ requestId }),
    async submitAssetEdit({ requestId, mediaType, options, source }) {
      const mode = options.edit_mode || options.mode;
      if (mediaType === 'audio' || mediaType === 'video' || (mediaType === 'image' && mode !== 'multi_angle')) {
        const assetId = item.asset_id || item.creation_asset_id || item.media?.asset_id || item.assetId || item.media?.assetId;
        if (!assetId || !source?.resource_id || item.available === false) reject('源素材不可用，请重新选择');
        if (!['library_item', 'generation_history'].includes(source.resource_type)) reject('无法确认素材来源');
        if (!current()) reject('入口已变化，请重新打开');
        const operation = mediaType + '.' + (mediaType === 'audio' ? mode.replace(/^audio_/, '') : mode);
        let parameters;
        try {
          parameters = await api.prepareEdit({ operation, options });
        } catch (error) {
          reject(error.message || '无法准备编辑素材');
        }
        if (!current()) reject('入口已变化，请重新打开');
        const origin = source.resource_type === 'library_item'
          ? { type: 'library_item', itemId: source.resource_id, assetId }
          : { type: 'generation_history', historyId: source.resource_id, assetId };
        return api.submit({ requestId, kind: 'media.edit', input: { operation, source: origin, parameters } });
      }
      let input;
      try {
        if (mediaType !== 'image') reject('当前会话暂不支持此类媒体编辑');
        const assetId = item.asset_id || item.creation_asset_id || item.media?.asset_id || item.assetId;
        if (!assetId || item.available === false) reject('原图不可用，请重新选择');
        const draft = { files: [{ assetId }] };
        if (mode === 'multi_angle') {
          const modelRef = options.modelRef || options.model_ref || item.modelRef || item.model_ref || item.source_snapshot?.modelRef || item.sourceSnapshot?.modelRef;
          if (!modelRef || !options.internal_prompt) reject('缺少可用的多机位模型或视角，请重新选择');
          Object.assign(draft, { modelRef, prompt: options.internal_prompt });
        } else reject('当前会话暂不支持此编辑方式');
        input = await api.prepareSubmission({ mediaType, input: draft });
        if (!current()) reject('入口已变化，请重新打开');
      } catch (error) {
        // 预检尚未发出写请求，可安全释放日志。
        reject(error.message || '无法读取目标对话');
      }
      const key = 'asset-edit-day:' + ownerId;
      const send = async () => {
        let sessionId, day, title;
        try {
          if (!current()) reject('入口已变化，请重新打开');
          const { items } = await api.listSessions({ limit: 100 });
          if (!current()) reject('入口已变化，请重新打开');
          day = conversationDay(now());
          const [, month, date] = day.split('-');
          title = '二次编辑 · ' + Number(month) + '月' + Number(date) + '日';
          let saved;
          try { saved = JSON.parse(globalThis.localStorage?.getItem(key) || 'null'); } catch { saved = null; }
          const known = saved?.day === day && items.find(s => s.id === saved.id);
          sessionId = (known || items.find(s => s.title === title && s.createdAt && conversationDay(new Date(s.createdAt)) === day))?.id;
        } catch (error) { reject(error.message); }
        const receipt = await api.submit({ requestId, sessionId, mediaType, input });
        if (!sessionId && current()) {
          try { globalThis.localStorage?.setItem(key, JSON.stringify({ day, id: receipt.session.id })); } catch { /* 存储不可用时，下次按正式会话列表查找。 */ }
          // 命名失败不能触发重复生成。
          try {
            const renamed = await api.rename({ sessionId: receipt.session.id, title });
            if (renamed?.id === receipt.session.id) return { ...receipt, session: { ...receipt.session, ...renamed } };
          } catch { /* 已受理，保留原回执，避免再次生成。 */ }
        }
        return receipt;
      };
      return globalThis.navigator?.locks ? navigator.locks.request(key, send) : send();
    },
  };
}

export async function imagePreview(api, receipt, current) {
  let { turn } = receipt;
  for (let i = 0; i < 300 && current(); i++) {
    const card = turn.cards[0];
    if (card?.status === 'ready' && (card.imageUrl || card.videoUrl || card.originalUrl)) return card;
    if (['failed','cancelled','deleted','materialization_failed'].includes(card?.status) || ['failed','cancelled','materialization_failed'].includes(turn.state)) throw new Error(card?.errorMessage || '编辑未完成，请查看二次编辑会话');
    await new Promise(resolve => setTimeout(resolve, 2000));
    if (!current()) break;
    try {
      turn = await api.getTurn({ sessionId: receipt.session.id, turnId: receipt.turn.id });
    } catch (error) {
      if (error.status === 404) throw new Error('该编辑结果已删除或无法访问', { cause: error });
      if (error.status && error.status < 500 && error.status !== 429) throw error;
      // 临时网络中断只重查原轮次，不重复提交生成。
    }
  }
  throw new Error('请在二次编辑会话中查看结果');
}
