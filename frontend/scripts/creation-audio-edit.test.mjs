import test from 'node:test';
import assert from 'node:assert/strict';
import { createAudioEditAction } from '../src/components/creation/CreationAudioEditAction.js';
const destination = { sessionId: 's', turnId: 'old', outputId: 'o', slotIndex: 0 };
const options = { requestId: 'r', start_time: 0, end_time: 1 };
function setup(transport) {
  let state = { ownerId: 'u', epoch: 1, deletedSessions: {}, turns: { s: { old: { cards: [{ id: 'o', status: 'done' }] } } } };
  const receipts = [];
  const store = { getState: () => state, applyTurnSnapshot: turn => { receipts.push(turn); return true; } };
  return { action: createAudioEditAction(store, transport), receipts, replace: next => { state = { ...state, ...next }; } };
}
const receipt = { turn: { id: 'new', sessionId: 's', edit_type: 'audio_edit', edit_mode: 'audio_trim', cards: [{ type: 'audio' }] } };
test('double submit shares request and appends once', async () => {
  let finish; let calls = 0;
  const env = setup({ editAudio: () => { calls++; return new Promise(resolve => { finish = resolve; }); } });
  const a = env.action({}, destination, options); const b = env.action({}, destination, options);
  finish(receipt); await Promise.all([a,b]); assert.equal(calls,1); assert.equal(env.receipts.length,1);
});
test('account change discards late receipt', async () => {
  let finish; const env = setup({ editAudio: () => new Promise(resolve => { finish = resolve; }) });
  const pending = env.action({}, destination, options); env.replace({ epoch: 2 }); finish(receipt);
  await assert.rejects(pending,/账号/); assert.equal(env.receipts.length,0);
});
test('deleted conversation discards late receipt', async () => {
  let finish; const env = setup({ editAudio: () => new Promise(resolve => { finish = resolve; }) });
  const pending = env.action({}, destination, options); env.replace({ deletedSessions: { s: true } }); finish(receipt);
  await assert.rejects(pending,/已删除/); assert.equal(env.receipts.length,0);
});
test('malformed receipt never mutates state', async () => {
  const env = setup({ editAudio: async () => ({ turn: { ...receipt.turn, id: 'old' } }) });
  await assert.rejects(env.action({},destination,options),/回执/); assert.equal(env.receipts.length,0);
});
test('failed submission can retry with same idempotency key', async () => {
  const keys=[]; const env=setup({ editAudio: async request => { keys.push(request.options.requestId); if(keys.length===1) throw new Error('offline'); return receipt; } });
  await assert.rejects(env.action({},destination,options),/offline/); await env.action({},destination,options);
  assert.deepEqual(keys,['r','r']); assert.equal(env.receipts.length,1);
});
for (const speed of [0.5, 3]) test('speed boundary ' + speed + ' saves independent edit', async () => {
  const env = setup({ editAudio: async () => ({ turn: { ...receipt.turn, edit_mode: 'audio_speed', speed } }) });
  await env.action({}, destination, { mode: 'audio_speed', requestId: 'speed', speed, preserve_pitch: true });
  assert.equal(env.receipts[0].speed, speed);
});
for (const speed of [0.49, 3.01, 1, NaN]) test('invalid speed ' + speed + ' never calls transport', async () => {
  let called = false;
  const env = setup({ editAudio: async () => { called = true; return receipt; } });
  await assert.rejects(env.action({}, destination, { mode: 'audio_speed', requestId: 'r', speed, preserve_pitch: true }), /变速/);
  assert.equal(called, false);
});
test('speed rejects trim receipt', async () => {
  const env = setup({ editAudio: async () => receipt });
  await assert.rejects(env.action({}, destination, { mode: 'audio_speed', requestId: 'r', speed: 2, preserve_pitch: true }), /回执/);
  assert.equal(env.receipts.length, 0);
});
