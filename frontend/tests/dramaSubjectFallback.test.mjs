import test from 'node:test';
import assert from 'node:assert/strict';
import { buildDramaSubjectMap, parseDramaSubjectMentions, serializeSubjectMentionEditor, showDramaPrompt } from '../src/utils/DramaSubjectMentions.js';

test('主体未加载时不暴露编号，编辑后仍保留原引用', () => {
  const [part] = parseDramaSubjectMentions('@[ABC]', new Map());
  assert.equal(part.kind, 'mention');
  assert.equal(part.name, '〔待确认主体〕');
  assert.equal(showDramaPrompt('@[ABC]', new Map()), part.name);
  const editor = { childNodes: [
    { nodeType: 3, textContent: '走出' },
    { nodeType: 1, dataset: { subjectId: part.id }, textContent: part.name },
    { nodeType: 3, textContent: '。' },
  ] };
  assert.equal(serializeSubjectMentionEditor(editor), '走出@[ABC]。');
});

test('三类主体按编号联动，普通名称不因同名重建变为引用', () => {
  for (const type of ['char', 'scene', 'prop']) {
    const map = buildDramaSubjectMap([{ id: 'abc', type, name: '新名称' }]);
    assert.equal(parseDramaSubjectMentions('@[ABC]', map)[0].name, '新名称');
    assert.equal(parseDramaSubjectMentions('新名称', map)[0].kind, 'text');
  }
});
