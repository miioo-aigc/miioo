import { waitForAssetOperation } from './assetOperations.js';

const stable = (value) => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item)
  ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => a.localeCompare(b))) : item);
const success = new Set(['success', 'succeeded', 'completed', 'complete']);
const failure = new Set(['failed', 'error', 'cancelled', 'canceled']);
const stateOf = (value) => String(value?.status || value?.state || '').toLowerCase();
const inputKey = (item) => stable(item);

/** Only unresolved writes are retained. Explicit success permits a new intentional write.
 * The storage contains resource identities/request fields, never credentials or file data. */
export function createAssetWriteJournal({ storage, key = 'asset-writes', uuid = () => crypto.randomUUID() } = {}) {
  let entries;
  try { entries = JSON.parse(storage?.getItem(key) || '[]'); } catch { entries = []; }
  if (!Array.isArray(entries)) entries = [];
  const running = new Map();
  const persist = () => { try { storage?.setItem(key, JSON.stringify(entries)); } catch { /* Keep in-memory protection if storage is unavailable. */ } };
  const forget = (entry) => { entries = entries.filter((item) => item !== entry); persist(); };

  return async function write(path, body, request, readOperation, { signal } = {}) {
    const signature = stable(body);
    // A partial response may leave unknown items selected. Replay the original frozen
    // batch for that subset instead of assigning unknown items a fresh identity.
    let entry = entries.find((item) => item.path === path && (stable(item.body) === signature || (
      path !== '/v1/canvas-project-imports' && Array.isArray(body.items) && body.items.length > 0 && Array.isArray(item.body?.items)
      && stable({ ...body, items: [] }) === stable({ ...item.body, items: [] })
      && body.items.every((input) => item.body.items.some((old) => inputKey(input) === inputKey(old)))
    )));
    if (!entry) { entry = { path, body: JSON.parse(signature), idempotencyKey: uuid() }; entries.push(entry); persist(); }
    if (running.has(entry.idempotencyKey)) return running.get(entry.idempotencyKey);
    const pending = (async () => {
      try {
        let result;
        if (!entry.operationId) {
          result = await request(entry.body, entry.idempotencyKey);
          if (result?.operation_id) { entry.operationId = result.operation_id; persist(); }
        }
        if (entry.operationId) result = await waitForAssetOperation(entry.operationId, readOperation, { signal });
        const value = result?.result ?? result;
        const rows = value?.items;
        const terminal = failure.has(stateOf(value)) || (path === '/v1/canvas-project-imports'
          ? !!(value?.project_id && value?.canvas_id)
          : Array.isArray(entry.body.items)
            ? (Array.isArray(rows) ? entry.body.items.every((input) => {
              const row = rows.find((item) => String(item.input?.resource_id ?? item.resource_id) === String(input.resource_id)
                && (!item.input?.resource_type || item.input.resource_type === input.resource_type));
              return row && (success.has(stateOf(row)) || failure.has(stateOf(row)));
            }) : success.has(stateOf(value)))
            : !!value?.id || success.has(stateOf(value)));
        if (terminal) forget(entry);
        return result;
      } catch (error) {
        // Network/5xx/timeout/unknown responses retain the request. Known rejection
        // before acceptance or an explicit operation failure permits a corrected retry.
        if (error.assetOperationTerminal || (!entry.operationId && [400, 422].includes(error.status))) forget(entry);
        throw error;
      }
    })();
    running.set(entry.idempotencyKey, pending);
    try { return await pending; } finally { running.delete(entry.idempotencyKey); }
  };
}
