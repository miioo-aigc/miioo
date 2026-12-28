/**
 * @file SubjectTextFields.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   SubjectTextFields  主体编辑面板的名称、描述和提示词字段组合
 *   TextField            由 components/ui 提供的通用受控文本输入
 *
 * ─── 依赖边界 ───────────────────────────────────────────────────────
 *   只接收字段值、变更回调和失焦回调
 *   不调用 API、不读取 Store、不依赖页面组件或主体生成任务
 *
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-07-15  从 SubjectPage 的 EditSubjectPanel 抽离文本字段组合
 *   2026-07-17  改为复用 components/ui/TextField，保留主体字段标签和保存回调
 *   2026-09-21  提示词增加 3000 字输入上限及现有 TextField 字数统计
 */
import NameField from '../ui/NameField';
import TextField from '../ui/TextField';

const pendingSelections = new WeakMap();

function rememberSelection(event) {
  const field = event.currentTarget;
  pendingSelections.delete(field);
  if (event.button !== 2 && !(event.button === 0 && event.ctrlKey && /Mac/.test(navigator.platform))) return;
  if (field.selectionStart === field.selectionEnd || field.ownerDocument.activeElement !== field) return;
  pendingSelections.set(field, {
    start: field.selectionStart, end: field.selectionEnd, direction: field.selectionDirection,
    value: field.value, time: event.timeStamp,
  });
}

function restoreContextSelection(event) {
  const field = event.currentTarget;
  const saved = pendingSelections.get(field);
  pendingSelections.delete(field);
  const doc = field.ownerDocument;
  if (!saved || event.timeStamp - saved.time > 2000 || doc.activeElement !== field || saved.value !== field.value) return;
  const { start: selectionStart, end: selectionEnd, direction } = saved;
  if (field.selectionStart === selectionStart && field.selectionEnd === selectionEnd) return;

  // textarea 不公开选区矩形，用相同排版的文本副本测量每行的选中范围。
  const mirror = doc.createElement('div');
  const style = getComputedStyle(field);
  for (const key of ['fontFamily', 'fontSize', 'fontWeight', 'fontStyle', 'lineHeight',
    'letterSpacing', 'wordSpacing', 'textAlign', 'textIndent', 'direction', 'tabSize',
    'whiteSpace', 'wordBreak', 'overflowWrap', 'padding']) {
    mirror.style[key] = style[key];
  }
  const box = field.getBoundingClientRect();
  Object.assign(mirror.style, {
    position: 'fixed', visibility: 'hidden', pointerEvents: 'none', boxSizing: 'border-box',
    left: `${box.left + field.clientLeft - field.scrollLeft}px`,
    top: `${box.top + field.clientTop - field.scrollTop}px`,
    width: `${field.clientWidth}px`, overflow: 'hidden', height: `${field.scrollHeight}px`,
  });
  const text = doc.createTextNode(field.value);
  mirror.append(text);
  doc.body.append(mirror);
  try {
    const range = doc.createRange();
    range.setStart(text, selectionStart);
    range.setEnd(text, selectionEnd);
    const { clientX: x, clientY: y } = event;
    for (const rect of range.getClientRects()) {
      if (x >= rect.left && x < rect.right && y >= rect.top && y < rect.bottom) {
        // 触摸板唤起菜单前，浏览器可能将原选区替换为单个词。不要取消原生菜单。
        field.setSelectionRange(selectionStart, selectionEnd, direction);
        break;
      }
    }
  } finally {
    mirror.remove();
  }
}

const selectionEvents = {
  onPointerDownCapture: rememberSelection,
  onContextMenuCapture: restoreContextSelection,
  onKeyDownCapture: event => pendingSelections.delete(event.currentTarget),
  onBlurCapture: event => pendingSelections.delete(event.currentTarget),
};

export default function SubjectTextFields({
  name,
  nameError,
  description,
  prompt,
  onNameChange,
  onDescriptionChange,
  onPromptChange,
  onNameBlur,
  onDescriptionBlur,
  onPromptBlur,
}) {
  return (
    <>
      <NameField label="角色名称" error={Boolean(nameError)} errorMsg={nameError} value={name} onChange={onNameChange} onBlur={onNameBlur} />
      <TextField label="描述" value={description} multiline {...selectionEvents} onChange={onDescriptionChange} onBlur={onDescriptionBlur} />
      <TextField label="提示词" value={prompt} multiline maxLength={3000} {...selectionEvents} onChange={onPromptChange} onBlur={onPromptBlur} />
    </>
  );
}
