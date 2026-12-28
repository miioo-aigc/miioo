import test from 'node:test';
import assert from 'node:assert/strict';
import { searchOfficialVoices } from '../src/components/creation/officialVoiceSearch.js';
import { K } from '../src/utils/cacheKeys.js';

const official = (fields) => ({ libraryTab: 'official', ...fields });

test('音色缓存使用新版键，保留失效前缀', () => {
  assert.ok(K.voiceLibrary().startsWith(`${K.voiceLibraryPrefix()}mio-v2:`));
  assert.ok(K.officialVoices().startsWith(`${K.officialVoicesPrefix()}mio-v2:`));
  assert.ok(K.voices().startsWith('voices:mio-v2:'));
});

test('属性优先于名称，不匹配标签、情绪或简介，筛选后仍按完整目录判断', () => {
  const narrator = official({ name: '活力旁白', ageGroup: '青年', description: '儿童绘本', language: '英语' });
  const named = official({ name: '儿童故事旁白', ageGroup: '中年' });
  const child = official({ name: '小小', ageGroup: '儿童', language: '中文' });
  const all = [narrator, named, official({ tags: ['儿童'], mood: '儿童' }), child];
  assert.deepEqual(searchOfficialVoices(all, all, '儿童'), [child, named]);
  assert.deepEqual(searchOfficialVoices([narrator], all, '儿童'), []);
  assert.deepEqual(searchOfficialVoices(all, all, '儿童绘本'), [narrator]);
});

test('自由词按名称、标签或情绪、简介排序，同档保持顺序', () => {
  const all = [{ description: '旁白' }, { tags: ['企业宣传与旁白'] }, { mood: '旁白' }, { name: '旁白' }].map(official);
  assert.deepEqual(searchOfficialVoices(all, all, '旁白'), [all[3], all[1], all[2], all[0]]);
  assert.deepEqual(searchOfficialVoices(all, all, ' '), all);
});
