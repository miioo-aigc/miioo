import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

test('官方音色库：旧缓存和新数据的性别选项、标签及筛选一致', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  try {
    const { normalizeOfficialVoice, getUniqueValues } = await server.ssrLoadModule('/src/components/creation/officialVoiceOptions.js');
    const voices = ['famale', ' FAMALE ', '女', 'male'].map((gender, id) =>
      normalizeOfficialVoice({ id, gender, tags: id === 3 ? ['男'] : ['famale', '女', '青年'] }));
    assert.deepEqual(getUniqueValues(voices, v => v.gender), ['男', '女']);
    assert.deepEqual(voices.filter(v => v.gender === '女').map(v => v.id), [0, 1, 2]);
    assert.deepEqual(voices[0].tags, ['女', '青年']);
    assert.deepEqual(voices[3].tags, ['男']);
  } finally { await server.close(); }
});
