import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/pages/StoryboardPage.jsx', import.meta.url), 'utf8');
const start = source.indexOf('    const unsubscribe = subscribeAssetChanges');
const end = source.indexOf('    return () => { active = false; unsubscribe(); };', start);
test('回焦不查询候选，真实历史变更仍查询', async () => {
 let handler; let requests = 0;
 const env = { subscribeAssetChanges: callback => { handler = callback; return () => {}; },
 shotsRef: { current: [{ id: 'shot' }] }, isBackendStoryboardId: () => true,
 finalizationPendingRef: { current: new Set() }, mediaRequestVersionRef: { current: new Map() },
 apiListStoryboardMediaCandidates: async () => { requests++; return []; }, projectId: 'project',
 setCandidateMediaMap: () => {}, setMediaLoadingMap: () => {}, showGlobalToast: () => {} };
 new Function(...Object.keys(env), 'let active = true; let version = 0;' + source.slice(start, end))(...Object.values(env));
 handler({ domain: 'focus' }); await Promise.resolve(); assert.equal(requests, 0);
 handler({ domain: 'history' }); await Promise.resolve(); assert.equal(requests, 1);
});
