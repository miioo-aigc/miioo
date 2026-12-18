/**
 * 创作草稿临时存储。
 *
 * IndexedDB 支持结构化克隆，可临时保存本地上传的 File/Blob、资产引用和参数，
 * 避免把大文件或 Blob URL 写入 sessionStorage/localStorage。
 * 2026-11-27 配音草稿统一恢复高级编辑能力，旧模式字段不再控制效果恢复。
 */

import { DEFAULT_DUBBING_EFFECTS } from './CreationDubbingEffectsDefaults.js';

export function resolveDubbingDraftState(draft) {
  const advancedEnabled = true;
  return {
    advancedEnabled,
    effects: {
      toneValues: {
        ...DEFAULT_DUBBING_EFFECTS.toneValues,
        ...draft?.dubbingEffects?.toneValues,
      },
      selectedEffects: Array.isArray(draft?.dubbingEffects?.selectedEffects)
        ? [...draft.dubbingEffects.selectedEffects]
        : [],
    },
  };
}

const DATABASE_NAME = 'miioo-creation-drafts';
const STORE_NAME = 'drafts';
const DATABASE_VERSION = 1;
const SUPPORTED_TYPES = new Set(['image', 'video', 'dubbing', 'music', 'shared']);
const MEMORY_STORE_KEY = '__miiooCreationDrafts__';
const PROMPT_STORAGE_PREFIX = 'miioo:creation_draft_prompt:';
export const CREATION_DRAFTS_CLEARED_EVENT = 'creation:drafts-cleared';
const scopeAliases = new Map();
const revokedScopes = new Set();

const memoryDrafts = globalThis[MEMORY_STORE_KEY] ?? new Map();
let storageEpoch = 0;
let storageMutationQueue = Promise.resolve();

if (!globalThis[MEMORY_STORE_KEY]) {
  globalThis[MEMORY_STORE_KEY] = memoryDrafts;
}

function savePromptFallback(type, prompt) {
  try {
    sessionStorage.setItem(`${PROMPT_STORAGE_PREFIX}${type}`, String(prompt ?? ''));
  } catch {
    // sessionStorage 仅作提示词兜底，写入失败不影响完整草稿缓存。
  }
}

function readPromptFallback(type) {
  try {
    return sessionStorage.getItem(`${PROMPT_STORAGE_PREFIX}${type}`) ?? '';
  } catch {
    return '';
  }
}

function openDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE_NAME)) {
        request.result.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function runTransaction(mode, type, value) {
  if (typeof indexedDB === 'undefined') return null;
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, mode);
      const store = transaction.objectStore(STORE_NAME);
      const request = mode === 'readonly' ? store.get(type) : value === undefined ? store.delete(type) : store.put(value, type);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

async function clearStoredDrafts() {
  if (typeof indexedDB === 'undefined') return;
  const database = await openDatabase();
  try {
    await new Promise((resolve, reject) => {
      const transaction = database.transaction(STORE_NAME, 'readwrite');
      const request = transaction.objectStore(STORE_NAME).clear();
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  } finally {
    database.close();
  }
}

function enqueueStorageMutation(operation) {
  const result = storageMutationQueue.then(operation, operation);
  storageMutationQueue = result.catch(() => {});
  return result;
}

export function creationDraftKey(type, scope) {
  if (!SUPPORTED_TYPES.has(type)) return null;
  if (!scope) return type;
  if (scope.ownerId == null || String(scope.ownerId) === '' || !scope.sessionKey) return null;
  let sessionKey = String(scope.sessionKey);
  const scopeKey = (key) => JSON.stringify([String(scope.ownerId), key]);
  if (revokedScopes.has(scopeKey(sessionKey))) return null;
  const visited = new Set();
  while (scopeAliases.has(scopeKey(sessionKey)) && !visited.has(sessionKey)) {
    visited.add(sessionKey); sessionKey = scopeAliases.get(scopeKey(sessionKey));
  }
  return JSON.stringify(['conversation-v1', String(scope.ownerId), sessionKey, type]);
}

export async function saveCreationDraft(type, draft, scope) {
  const key = creationDraftKey(type, scope);
  if (!key) return;
  const writeEpoch = storageEpoch;
  const nextDraft = {
    ...draft,
    updatedAt: Date.now(),
    draftRevision: globalThis.crypto.randomUUID(),
  };
  memoryDrafts.set(key, nextDraft);
  savePromptFallback(key, nextDraft.prompt);
  try {
    await enqueueStorageMutation(() => writeEpoch === storageEpoch ? runTransaction('readwrite', key, nextDraft) : null);
  } catch {
    // 浏览器不支持或存储空间不足时，不阻断当前创作流程。
  }
}

export function readCreationDraftFromMemory(type, scope) {
  const key = creationDraftKey(type, scope);
  if (!key) return null;
  return memoryDrafts.get(key) ?? null;
}

export async function readCreationDraft(type, scope) {
  const key = creationDraftKey(type, scope);
  if (!key) return null;

  // 提示词兜底只用于 IndexedDB 没有完整草稿的情况，不能提前返回并遮蔽其中的 File/Blob。
  const memoryDraft = memoryDrafts.get(key);
  if (memoryDraft) return memoryDraft;

  const readEpoch = storageEpoch;
  try {
    // 退出清理与草稿写入串行执行；新账号读取前必须等待旧账号草稿彻底删除。
    await storageMutationQueue;
    if (readEpoch !== storageEpoch) return null;
    const storedDraft = await runTransaction('readonly', key);
    if (readEpoch !== storageEpoch) return null;
    // IndexedDB 读取期间用户可能已写入了更新的草稿，优先保留内存中的新版本。
    const latestDraft = memoryDrafts.get(key);
    if (latestDraft) return latestDraft;
    if (storedDraft) {
      memoryDrafts.set(key, storedDraft);
      savePromptFallback(key, storedDraft.prompt);
      return storedDraft;
    }

    const prompt = readPromptFallback(key);
    return prompt ? { prompt } : null;
  } catch {
    if (readEpoch !== storageEpoch) return null;
    // IndexedDB 不可用时仍保留提示词兜底，但不伪造素材草稿。
    const prompt = readPromptFallback(key);
    return prompt ? { prompt } : null;
  }
}

export async function clearCreationDrafts() {
  storageEpoch += 1;
  memoryDrafts.clear();
  scopeAliases.clear();
  revokedScopes.clear();
  try {
    for (let index = sessionStorage.length - 1; index >= 0; index -= 1) {
      const key = sessionStorage.key(index);
      if (key?.startsWith(PROMPT_STORAGE_PREFIX)) sessionStorage.removeItem(key);
    }
  } catch {
    // sessionStorage 不可用时继续清理内存和 IndexedDB。
  }

  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(CREATION_DRAFTS_CLEARED_EVENT));
  }

  try {
    await enqueueStorageMutation(clearStoredDrafts);
  } catch {
    // IndexedDB 不可用或清理失败时，内存与提示词兜底仍已清空。
  }
}


/** A mounted composer's lease: clearing/logout/disposal prevents late callbacks from saving. */
export function createScopedCreationDraftStorage(scope, isCurrent = () => true, shareContent = false) {
  const epoch = storageEpoch;
  let disposed = false;
  const active = () => !disposed && epoch === storageEpoch && isCurrent();
  return {
    save(type, draft) {
      if (!active()) return Promise.resolve();
      if (!shareContent) return saveCreationDraft(type, draft, scope);
      const { prompt, promptHTML, files, firstFrameFile, lastFrameFile, ...settings } = draft;
      return Promise.all([
        saveCreationDraft('shared', { prompt, promptHTML, files, firstFrameFile, lastFrameFile }, scope),
        saveCreationDraft(type, settings, scope),
      ]);
    },
    readMemory(type) {
      if (!active()) return null;
      const settings = readCreationDraftFromMemory(type, scope);
      const shared = shareContent && readCreationDraftFromMemory('shared', scope);
      return shared ? { ...settings, ...shared } : settings;
    },
    read: async (type) => {
      if (!active()) return null;
      const [draft, shared] = await Promise.all([readCreationDraft(type, scope), shareContent && readCreationDraft('shared', scope)]);
      if (!active()) return null;
      return shared ? { ...draft, ...shared } : draft;
    },
    dispose: () => { disposed = true; },
  };
}

/** Expiring a temporary scope also revokes late writes from its mounted editor. */
export async function expireCreationDraftScope(scope) {
  const rawScope = JSON.stringify([String(scope.ownerId), String(scope.sessionKey)]);
  // Expiring an old temporary alias must never delete its formal destination.
  const keys = scopeAliases.has(rawScope) ? [] : ['image', 'video', 'dubbing', 'shared'].map((type) => creationDraftKey(type, scope)).filter(Boolean);
  revokedScopes.add(JSON.stringify([String(scope.ownerId), String(scope.sessionKey)]));
  for (const key of keys) {
    memoryDrafts.delete(key);
    try { sessionStorage.removeItem(PROMPT_STORAGE_PREFIX + key); } catch { /* unavailable storage */ }
    try { await enqueueStorageMutation(() => runTransaction('readwrite', key, undefined)); } catch { /* best effort cleanup */ }
  }
}

/** Move all media drafts after acceptance; old mounted saves redirect to the formal scope.
 * Keep the complete draft after acceptance.
 * isCurrent protects logout/account changes across asynchronous storage reads. */
export async function acceptCreationDraftScope({ ownerId, fromKey, toKey, isCurrent = () => true }) {
  const epoch = storageEpoch;
  const current = () => epoch === storageEpoch && isCurrent();
  if (fromKey === toKey) return current();
  const aliasKey = JSON.stringify([String(ownerId), String(fromKey)]);
  if (fromKey !== toKey && scopeAliases.get(aliasKey) === String(toKey)) return true;
  const from = { ownerId, sessionKey: fromKey };
  const to = { ownerId, sessionKey: toKey };
  const types = ['image', 'video', 'dubbing', 'shared'];
  const drafts = await Promise.all(types.map((type) => readCreationDraft(type, from)));
  if (!current()) return false;
  const targets = await Promise.all(types.map((type) => readCreationDraft(type, to)));
  if (!current()) return false;
  // Refresh from memory after reads: an editor may have saved newer content meanwhile.
  for (let index = 0; index < types.length; index++) {
    const type = types[index];
    const source = readCreationDraftFromMemory(type, from) || drafts[index];
    const target = readCreationDraftFromMemory(type, to) || targets[index];
    if (fromKey !== toKey && target) continue;
    if (!source) continue;
    // save updates memory synchronously; do not yield between the final read and write.
    void saveCreationDraft(type, source, to);
  }
  if (fromKey !== toKey) {
    const oldKeys = types.map((type) => creationDraftKey(type, from));
    scopeAliases.set(JSON.stringify([String(ownerId), String(fromKey)]), String(toKey));
    for (const key of oldKeys) {
      memoryDrafts.delete(key);
      try { sessionStorage.removeItem(PROMPT_STORAGE_PREFIX + key); } catch { /* unavailable storage */ }
      void enqueueStorageMutation(() => runTransaction('readwrite', key, undefined)).catch(() => {});
    }
  }
  return true;
}
