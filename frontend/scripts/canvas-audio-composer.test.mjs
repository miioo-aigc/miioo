import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { dubbingSubmission } from '../src/utils/dubbingSubmission.js';

const read = (name) => readFileSync(new URL(`../src/components/${name}`, import.meta.url), 'utf8');
test('模型不可用时阻止发送，可用后先选择音色再校验台词', () => {
  const source = read('canvas/CanvasAudioCreationPanel.jsx');
  const body = source.match(/const send = \(\) => \{([\s\S]*?)\n  \};/)[1];
  const run = (voice, text, model, available = Boolean(model), accepted = false) => {
    const events = [];
    const send = new Function('getPromptSnapshot', 'voice', 'controls', 'setVoiceOpen', 'setFeedback', 'showGlobalToast', 'onGenerate', 'nodeId', 'effects', 'modelAvailable', 'dubbingSubmission', 'onGuestLogin', 'expanded', 'onExpandedChange', body);
    send(() => ({ requestText: text }), voice, { model },
      (open) => events.push(['voice', open]), (message) => { if (message) events.push(['feedback', message]); },
      (...args) => events.push(['toast', ...args]), ({ prompt, onAccepted }) => {
        events.push(['generate', prompt]);
        if (accepted) onAccepted();
      }, 'audio-1', {}, available, dubbingSubmission, null, true, value => events.push(['expanded', value]));
    return events;
  };
  assert.deepEqual(run(null, '', null), []);
  assert.deepEqual(run(null, '台词', 'model'), [['voice', true]]);
  assert.deepEqual(run({ id: 'voice' }, '  ', 'model'), [['toast', 'warning', '请先输入台词']]);
  assert.deepEqual(run({ id: 'voice' }, '台词', null), []);
  assert.deepEqual(run({ id: 'voice' }, '台词', null, true), [['feedback', '请先选择模型']]);
  assert.deepEqual(run({ id: 'voice' }, '台词', 'model'), [['generate', '台词']]);
  assert.deepEqual(run({ id: 'voice' }, '台词', 'model', true, true), [['generate', '台词'], ['expanded', false]]);
  const tagged = run({ id: 'voice' }, '{happy}台词{/happy}', 'model');
  assert.equal(tagged[0][1], 'warning');
  assert.equal(tagged.length, 1, '不支持的情绪标记只提示，不提交也不收起');
  const confirm = source.slice(source.indexOf('onConfirm='));
  assert.match(confirm, /setVoiceOpen\(false\)/);
  assert.doesNotMatch(confirm, /\bsend\(|onGenerate/);
});
test('音频使用独立高级创作组件，草稿状态保留在常驻节点外壳', () => {
  assert.match(read('canvas/CanvasCreationPanel.jsx'), /<CanvasAudioCreationPanel/);
  assert.match(read('canvas/CanvasNodeShell.jsx'), /audioDraft/);
});
test('音频发送按模型可用性禁用，点击时校验文字', () => {
  const source = read('canvas/CanvasAudioCreationPanel.jsx');
  assert.match(source, /<CreationSendButton onClick=\{send\} disabled=\{!onGuestLogin && !modelAvailable\} \/>/);
  assert.match(source, /if \(!snapshot\.requestText\?\.trim\(\)\)/);
  assert.match(source, /if \(!modelAvailable\)/);
});
test('音频空编辑区光标让开音色卡片12px，非空保留绕排', () => {
  const source = read('canvas/CanvasAudioCreationPanel.jsx');
  const editor = read('creation/CreationPromptEditor.jsx');
  const css = read('canvas/canvas-nodes.css');
  assert.match(source, /voiceWrapGap=\{12\}/);
  assert.match(editor, /data-empty=\{!hasContent\}/);
  assert.match(css, /\.canvas-audio-creation-panel \.creation-prompt-editor--voice-wrap\[data-empty='true'\]\s*\{[^}]*padding-left: var\(--creation-voice-wrap-width\)/s);
  assert.match(css, /\.canvas-audio-creation-panel \.creation-prompt-editor--voice-wrap\[data-empty='true'\]::before\s*\{\s*display: none;/s);
});
test('复用高级编辑、音色弹窗和工具栏，不新增模式开关', () => {
  assert.ok(existsSync(new URL('../src/components/canvas/CanvasAudioCreationPanel.jsx', import.meta.url)));
  const source = read('canvas/CanvasAudioCreationPanel.jsx');
  for (const component of ['CreationPromptEditor', 'CreationDubbingAdvancedToolbar', 'DubbingVoiceModal', 'useCreationPromptInteraction']) assert.ok(source.includes(component));
  assert.match(source, /dubbingAdvancedEnabled: true/);
  assert.match(source, /getPromptSnapshot/);
  assert.match(source, /currentVoice=\{voice\?\.id\}/);
  assert.match(source, /handleFileSelect:/);
  assert.doesNotMatch(source, /onAdvancedChange/);
});
test('高级操作按需展开，模型、配音参数和发送保持在常驻行', () => {
  const source = read('canvas/CanvasAudioCreationPanel.jsx');
  const css = read('canvas/canvas-nodes.css');
  const rows = source.split('<div className="canvas-audio-creation-panel__advanced-row">');
  assert.equal(rows.length, 3);
  assert.match(rows[0], /paramsExpanded &&\s*$/);
  assert.match(rows[1], /<CreationDubbingAdvancedToolbar/);
  assert.doesNotMatch(rows[1], /<CreationSendButton/);
  assert.match(rows[2], /<CanvasMediaControls[\s\S]*<CreationDubbingParams[\s\S]*<CreationSendButton/);
  assert.match(css, /\.canvas-audio-creation-panel \.composer-surface__toolbar\s*\{[^}]*flex-direction: column;[^}]*align-items: stretch;/s);
  assert.match(css, /\.canvas-audio-creation-panel__advanced-row\s*\{[^}]*justify-content: space-between;[^}]*gap: 32px;/s);
  assert.doesNotMatch(css, /\.canvas-audio-creation-panel__controls\s*\{/);
  assert.match(css, /canvas-audio-creation-panel \.composer-surface__body[^}]*height: 110px/s);
});
