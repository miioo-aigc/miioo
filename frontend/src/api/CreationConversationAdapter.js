/** Mio 会话的唯一响应边界。领域状态保留原值，展示组件只选择对应的展示方式。 */
const fail = () => { throw new Error('会话接口响应结构无效'); };
const id = value => typeof value === 'string' && value ? value : fail();
const active = new Set(['accepted', 'queued', 'submitted', 'processing', 'materializing']);
const states = new Set([...active, 'completed', 'ready', 'partial', 'failed', 'cancelled', 'unknown', 'materialization_failed', 'deleted']);
const state = value => states.has(value) ? value : fail();
export const isGenerating = value => active.has(value);
const pending = value => isGenerating(value) || value === 'unknown';
export const needsConfirmation = turn => pending(turn.state) || turn.cards.some(card => pending(card.status));

// 配音任务完成后，资产历史可能稍晚才写入。等待播放地址不影响会话删除或新提交。
export const awaitingAudioHistory = card => card.type === 'audio' && card.status === 'ready' && !card.audioUrl;

const refusals = new Set([
  'SESSION_DELETED', 'SESSION_LIMIT_REACHED', 'IDEMPOTENCY_CONFLICT',
  'IMAGE_OPERATION_UNSUPPORTED', 'IMAGE_REFERENCE_LIMIT', 'VIDEO_INPUT_CHANGED',
  'COMPUTE_QUOTA_EXCEEDED', 'VIDEO_QUOTA_EXCEEDED', 'AUDIO_CONCURRENCY_LIMIT',
  'MODEL_HIDDEN', 'PROVIDER_DISABLED', 'PROVIDER_NOT_CONFIGURED',
  'ASSET_NOT_FOUND', 'MATERIAL_NOT_FOUND', 'MATERIAL_NOT_ACTIVE', 'VIDEO_CAPABILITIES_STALE', 'VOICE_UNAVAILABLE',
]);
const invalidInput = new Set([
  'BODY_INVALID', 'VIDEO_MODE_UNSUPPORTED', 'AUDIO_ID_INVALID',
  'IMAGE_INPUT_INVALID', 'VIDEO_INPUT_INVALID', 'VIDEO_MATERIAL_MODE_UNSUPPORTED',
  'AUDIO_INPUT_INVALID', 'AUDIO_TEXT_MARKER_INVALID',
]);

export function normalizeConversationSession(raw) {
  if (typeof raw?.title !== 'string' || !Number.isFinite(Date.parse(raw.lastAcceptedAt))) return fail();
  return { id: id(raw.id), title: raw.title, lastAcceptedAt: raw.lastAcceptedAt, createdAt: raw.createdAt };
}

function normalizeCard(card) {
  if (!['image', 'video', 'audio'].includes(card?.type) || !Number.isInteger(card.index) || card.index < 0) return fail();
  const normalized = { ...card, id: id(card.id), status: state(card.status) };
  if (card.type === 'image') normalized.imageUrl = card.previewUrl || card.originalUrl || card.thumbnailUrl;
  if (card.type === 'video') {
    normalized.videoUrl = card.videoUrl || card.originalUrl || card.previewUrl;
    normalized.posterUrl = card.posterUrl || card.thumbnailUrl;
  }
  if (card.type === 'audio') normalized.audioUrl = card.audioUrl || card.originalUrl || card.previewUrl;
  return normalized;
}

// 重签结果合并到原草稿，缺失的可选字段不能覆盖已有名称、角色或预览。
const present = fields => Object.fromEntries(Object.entries(fields).filter(([, value]) => value != null && value !== ''));

function referenceFile(item) {
  if (item.available === false) return item;
  const mediaType = item.mediaType || item.contentType?.split('/')[0];
  const url = item.originalUrl || (mediaType === 'image' ? item.thumbnailUrl : undefined);
  const video = mediaType === 'video';
  const posterUrl = item.posterUrl || item.thumbnailUrl;
  return present({ ...item, mediaType, url,
    previewUrl: video ? posterUrl : item.thumbnailUrl || item.previewUrl || url,
    ...(video && { posterUrl, videoUrl: item.previewVideoUrl || item.originalUrl }),
    ...(item.materialId && { isLiveMaterial: true, assetId: item.materialId }) });
}

/** 有序输入槽位和同批签出的预览共用一份引用，重签只替换媒体字段。 */
export function projectReferences(references) {
  const result = { referenceFiles: references.map(referenceFile), refImages: [], refVideos: [], refAudios: [] };
  for (const file of result.referenceFiles) {
    if (file.available === false || file.previewUnavailable) continue;
    if (file.role === 'first_frame') result.firstFrameFile = file;
    else if (file.role === 'last_frame') result.lastFrameFile = file;
    else if (file.mediaType === 'video') result.refVideos.push(file);
    else if (file.mediaType === 'audio') result.refAudios.push(file);
    else result.refImages.push(file);
  }
  result.firstFrame = result.firstFrameFile?.url || '';
  result.lastFrame = result.lastFrameFile?.url || '';
  return result;
}

/** 请求按身份去重，按原始槽位还原角色与顺序。不可用项不继承旧签名。 */
export function resolvedReferences(references, raw, turnId) {
  if (!Array.isArray(raw?.assets) || !Array.isArray(raw.materials)) return fail();
  const assets = new Map(raw.assets.map(item => [item.assetId, item]));
  const materials = new Map(raw.materials.map(item => [item.materialId, item]));
  return references.map(({ assetId, materialId, role, mediaType, name }) => {
    const item = materialId ? materials.get(materialId) : assets.get(assetId);
    if (typeof item?.available !== 'boolean') return fail();
    if (!item.available) return present({ assetId, materialId, available: false, referenceUnavailable: true });
    return present({ ...item, role, mediaType, name, turnId });
  });
}

function normalizeInput(input, mediaType) {
  const { parameters = {}, references = [] } = input;
  if (input.modelRef != null) id(input.modelRef);
  const media = projectReferences(references);
  return {
    ...input, references, ...media, genType: mediaType === 'audio' ? 'dubbing' : mediaType,
    prompt: mediaType === 'audio' ? input.text : parameters.prompt,
    ratio: mediaType === 'image' ? parameters.aspectRatio : parameters.ratio,
    resolution: mediaType === 'image' ? parameters.size : parameters.resolution,
    count: parameters.n, duration: parameters.durationSeconds, refMode: parameters.mode,
    sound: parameters.generateAudio,
    voiceId: input.voiceRef, speed: parameters.speed, pitch: parameters.pitch, volume: parameters.volume,
  };
}

export function normalizeConversationTurn(raw, sessionId) {
  if (!['image', 'video', 'audio'].includes(raw?.mediaType) || !Number.isInteger(raw.sequence) || raw.sequence < 1 || !raw.input || !Array.isArray(raw.cards)
    || (sessionId && raw.sessionId !== sessionId)) return fail();
  const cards = raw.cards.map(normalizeCard).sort((a, b) => a.index - b.index);
  return { id: id(raw.id), sessionId: id(raw.sessionId), sequence: raw.sequence, requestId: id(raw.requestId),
    mediaType: raw.mediaType, taskId: raw.taskId, state: state(raw.state), expectedCount: raw.expectedCount,
    input: normalizeInput(raw.input, raw.mediaType), cards, createdAt: raw.createdAt };
}

export function normalizeConversationReceipt(raw, expected) {
  const requestId = id(raw?.requestId);
  if (requestId !== expected.requestId) return fail();
  const session = normalizeConversationSession(raw.session);
  if (expected.sessionId && session.id !== expected.sessionId) return fail();
  const turn = normalizeConversationTurn(raw.turn, session.id);
  if (turn.requestId !== requestId) return fail();
  return { requestId, session, turn };
}

function page(raw, normalize) {
  if (!Array.isArray(raw?.items) || (raw.nextCursor !== null && typeof raw.nextCursor !== 'string')) return fail();
  return { items: raw.items.map(normalize), nextCursor: raw.nextCursor };
}

export function createConversationAdapter(api) {
  async function call(name, args) {
    try {
      return await api[name](args);
    } catch (source) {
      const { status, code } = source;
      // 仅明确的客户端拒绝能释放原请求。网关或网络错误即使带同名码也不能解锁。
      const clientError = status >= 400 && status < 500 && status !== 408;
      const error = new Error(source.message || '会话请求失败', { cause: source });
      error.status = status;
      if (clientError) error.code = code === 'SESSION_NOT_FOUND' && status === 404 ? 'SESSION_DELETED' : code;
      error.definitiveRejection = name === 'submit' && clientError &&
        (refusals.has(error.code) || (status === 400 && invalidInput.has(code)));
      if (code === source.message) error.message = error.definitiveRejection
        ? '本次创作未受理，请检查输入素材和模型设置' : '会话请求失败，请稍后重试';
      if (error.code === 'SESSION_HAS_ACTIVE_TASKS') error.message = '此会话有未完成或待确认任务，暂时无法删除';
      if (error.code === 'VIDEO_CAPABILITIES_STALE') error.message = '视频模型能力已更新，请重新选择参数';
      if (error.code === 'VOICE_UNAVAILABLE') error.message = '此音色暂不可用，请重新选择';
      if (['ASSET_NOT_FOUND', 'MATERIAL_NOT_FOUND', 'MATERIAL_NOT_ACTIVE'].includes(error.code)) error.message = '参考素材已不可用，请移除或替换';
      throw error;
    }
  }

  const snapshot = async (name, args) => {
    const turn = normalizeConversationTurn(await call(name, args), args.sessionId);
    return turn.id === args.turnId ? turn : fail();
  };
  const resolve = async ({ references, turnId, signal }) => {
    const raw = await call('resolveReferences', { references, turnId, signal });
    return resolvedReferences(references, raw, turnId);
  };
  return {
    listSessions: async (args = {}) => {
      const raw = await call('listSessions', args);
      if (!Number.isInteger(raw?.total) || raw.total < 0) return fail();
      return { ...page(raw, normalizeConversationSession), total: raw.total };
    },
    listTurns: async args => page(await call('listTurns', args), item => normalizeConversationTurn(item, args.sessionId)),
    listActiveTurns: async (args = {}) => page(await call('listActiveTurns', args), item => normalizeConversationTurn(item)),
    getTurn: args => snapshot('getTurn', args),
    prepareSubmission: api.prepareSubmission,
    submit: async args => normalizeConversationReceipt(await call('submit', args), args),
    findSubmission: async args => {
      const raw = await call('findSubmission', args).catch(error => {
        if (error.status === 404 && error.code === 'TURN_NOT_FOUND') return null;
        throw error;
      });
      return raw === null ? null : normalizeConversationReceipt(raw, args);
    },
    rename: async args => {
      const session = normalizeConversationSession(await call('rename', args));
      return session.id === args.sessionId ? session : fail();
    },
    delete: args => call('delete', args),
    resolveTurnReferences: async args => {
      const items = await resolve(args);
      if (args.purpose !== 'detail' && items.some(item => !item.available)) throw new Error('本轮存在不可用的参考素材');
      return projectReferences(items);
    },
    resolveDraftReferences: async args => (await resolve(args)).map(referenceFile),
    saveToAsset: async args => {
      const saved = await call('saveToAsset', args);
      const item = saved.items[0].result;
      if (!item?.assetId) throw new Error('保存回执缺少资产编号');
      return item;
    },
    download: api.download,
    deleteOutput: args => snapshot('deleteOutput', args),
    recover: args => snapshot('recover', args),
    stopDubbing: args => snapshot('stopDubbing', args),
  };
}
