import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const homeSource = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
const subjectSource = readFileSync(new URL('../src/pages/SubjectPage.jsx', import.meta.url), 'utf8');
const apiSource = readFileSync(new URL('../src/api/subject.js', import.meta.url), 'utf8');

test('首页保存三类主体总数并传给主体页', () => {
  assert.match(homeSource, /total: page\.total/);
  assert.match(homeSource, /charTotal=\{subjectPageMeta\.chars\.total\}/);
  assert.match(homeSource, /sceneTotal=\{subjectPageMeta\.scenes\.total\}/);
  assert.match(homeSource, /propTotal=\{subjectPageMeta\.props\.total\}/);
});

test('主体页标签优先显示服务端总数并为旧响应保留降级逻辑', () => {
  assert.match(subjectSource, /char: resolveSubjectCount\(charTotal, chars\.length\)/);
  assert.match(subjectSource, /scene: resolveSubjectCount\(sceneTotal, scenes\.length\)/);
  assert.match(subjectSource, /prop: resolveSubjectCount\(propTotal, props\.length\)/);
  assert.match(subjectSource, /total === null \|\| total === undefined \|\| total === ''/);
  assert.match(apiSource, /hasMore: false, total: list\.length/);
});
