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
  const condition = script.match(/\{([^{}\n]+)\s*\? \(\s*<div[^>]*>\s*<Button[^>]*onClick=\{handleDownloadScript\}/)?.[1];
  assert.ok(condition, '必须找到实际下载/修改按钮分支');
  const evaluate = new Function('scriptSubjectConfirmed', 'outlineIsSnapshot', 'scriptModificationMode', 'return (' + condition + ');');
  for (const snapshot of [false, true]) {
    for (const previousModification of [false, true]) {
      assert.equal(evaluate(true, snapshot, previousModification), true, '已确认后快照及历史修改模式不能否决按钮');
      assert.equal(evaluate(false, snapshot, previousModification), false, '修改剧本或明确失败后恢复下一步');
    }
  }
  assert.ok(script.includes('hideEpisodeActions={scriptSubjectConfirmed}'));
  assert.doesNotMatch(script, /setScriptModificationMode/);
});

test('主体解析明确终态失败才回退确认态', () => {
  assert.ok(home.includes("if (err.taskTerminal) {"));
  assert.ok(home.includes("localStorage.setItem(scriptSubjectConfirmedKey(projectId), 'false')"));
});
