import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const home = readFileSync(new URL('../src/pages/Home.jsx', import.meta.url), 'utf8');
const script = readFileSync(new URL('../src/pages/ScriptPage.jsx', import.meta.url), 'utf8');

test('剧本主体确认状态按项目持久化，并由项目加载恢复', () => {
  assert.ok(home.includes('miioo_script_subject_confirmed_${projectId}'));
  assert.ok(home.includes('setScriptSubjectConfirmed(readScriptSubjectConfirmed(projectId, cachedUnlockedSteps))'));
  assert.ok(home.includes('setScriptSubjectConfirmed(readScriptSubjectConfirmed(projectId, restoredUnlockedSteps))'));
});

test('点击生成主体写入确认态，只有确认修改剧本才清除', () => {
  assert.ok(script.includes("onScriptSubjectConfirmedChange?.(true); onGoToSubject?.('char')"));
  assert.ok(script.indexOf('onScriptSubjectConfirmedChange?.(false)') > script.indexOf('handleConfirmModifyScript'));
  assert.doesNotMatch(script, /scriptSubjectConfirmed[^\n]*(chars|scenes|props|total|length)/);
});

test('右上角动作和剧集只读态统一由确认态控制', () => {
  assert.ok(script.includes('hideEpisodeActions={!outlineIsSnapshot && scriptSubjectConfirmed && !scriptModificationMode}'));
  assert.ok(script.includes('!outlineIsSnapshot && scriptSubjectConfirmed && !scriptModificationMode ? ('));
});

test('主体解析明确终态失败才回退确认态', () => {
  assert.ok(home.includes("if (err.taskTerminal) {"));
  assert.ok(home.includes("localStorage.setItem(scriptSubjectConfirmedKey(projectId), 'false')"));
});
