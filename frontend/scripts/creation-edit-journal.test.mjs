import test from 'node:test';
import assert from 'node:assert/strict';
import { createEditJournal, withEditRecovery } from '../src/components/creation/CreationEditJournal.js';
const destination = { sessionId: 's', turnId: 't', outputId: 'o', slotIndex: 0 };
function storage() { const map = new Map(); return { getItem: k => map.get(k), setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) }; }
test('uncertain edit survives reopening and is queried without a new submission', async () => {
  const disk = storage(); let submits = 0;
  const api = withEditRecovery({ editAudio: async () => { submits++; throw new Error('offline'); } }, createEditJournal('u', disk));
  await assert.rejects(api.editAudio({ destination, options: { mode: 'audio_trim', requestId: 'old' } }), /offline/);
  let queried;
  const reopened = withEditRecovery({ editAudio: async () => { submits++; }, findEdit: async args => { queried = args; return { turn: { id: 'new' } }; } }, createEditJournal('u', disk));
  const result = await reopened.editAudio({ destination, options: { mode: 'audio_trim', requestId: 'new' } });
  assert.equal(submits, 1); assert.equal(queried.requestId, 'old'); assert.equal(result.turn.id, 'new');
});
test('account isolation and explicit rejection clear only the owning request', async () => {
  const disk = storage(); const a = createEditJournal('a', disk); const b = createEditJournal('b', disk);
  a.save('editAudio', destination, 'audio_trim', 'r'); assert.equal(b.read('editAudio', destination, 'audio_trim'), null);
  const api = withEditRecovery({ editVideo: async () => { throw Object.assign(new Error('reject'), { rejected: true }); } }, a);
  await assert.rejects(api.editVideo({ destination, options: { mode: 'trim', requestId: 'v' } }));
  assert.equal(a.read('editVideo', destination, 'trim'), null); assert.equal(a.read('editAudio', destination, 'audio_trim').requestId, 'r');
});
test('missing lookup never resubmits a pending edit', async () => {
  const journal = createEditJournal('u', storage()); journal.save('editAudio', destination, 'audio_trim', 'r');
  let called = false;
  const api = withEditRecovery({ editAudio: async () => { called = true; } }, journal);
  await assert.rejects(api.editAudio({ destination, options: { mode: 'audio_trim' } }), /待确认/); assert.equal(called, false);
});
