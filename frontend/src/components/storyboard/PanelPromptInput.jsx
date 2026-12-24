/**
 * @file PanelPromptInput.jsx
 * @structure-index
 *
 * ─── 提示词编辑器 ───────────────────────────────────────────────
 *   PanelPromptInput       contentEditable 提示词编辑、计数和展示态切换
 *   原子提及编辑           主体/参考素材提及插入、删除、光标和粘贴处理
 *   ReferenceMentionDropdown  已拆分至独立组件，页面只保留编辑器状态与选择回调
 *   SubjectTag             展示态提及标签
 *
 * ─── 依赖边界 ─────────────────────────────────────────────────────
 *   通过 value、referenceItems 和 onChange 接收页面/生成面板数据；
 *   不读取 StoryboardPage 的闭包变量，不调用 API、Store 或业务副作用。
 *   insertMention 仅通过 forwardRef 暴露给业务面板的参考素材快捷入口。
 *
 * ─── 更新记录 ─────────────────────────────────────────────────────
 *   2026-07-15  从 StoryboardPage 抽离提示词编辑、原子提及和提及下拉，保持原交互与回调签名
 *   2026-07-17  抽离提示词类型常量、SubjectTag 和字符计数展示，编辑器状态与光标逻辑保持不变
 *   2026-07-17  拆分 ReferenceMentionDropdown，保留编辑器提及插入与光标逻辑
 *   2026-08-05  修复标签删除后光标跳到段尾，以及展示态首次点击无法激活/光标定位到段尾的问题；保留点击坐标并在编辑态挂载后恢复光标
 *   2026-08-05  参考图标签名称最多展示10个字符，超出部分以省略号显示，底层引用名称保持不变
 *   2026-08-10  首尾帧模式支持纯文本提示词展示与编辑，隔离参考图标签绑定
 *   2026-09-21  图片、视频提示词输入和计数上限由 1000 统一为 3000 字
 */

import { useEffect, useRef, useState, forwardRef, useImperativeHandle } from 'react';
import { MENTION_TYPE_COLOR } from './PanelPromptConstants';
import ReferenceMentionDropdown from './ReferenceMentionDropdown';
import { PromptCharacterCount, SubjectTag } from './PanelPromptPrimitives';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba PuHuiTi 2.0',system-ui,sans-serif";

// ─── 主体 @ 下拉（角色/场景/道具，用于提示词输入框）─────────────────────────────

const MAX_PROMPT_LEN = 3000;

function truncateMentionName(name, maxLength = 10) {
  const text = String(name ?? '');
  return Array.from(text).length > maxLength
    ? `${Array.from(text).slice(0, maxLength).join('')}…`
    : text;
}

// ── DOM helpers for atomic mention editing ────────────────────────────────────

function buildMentionPattern(allSubjects) {
  const names = [...new Set(allSubjects.map((s) => s.name).filter(Boolean))].sort((a, b) => b.length - a.length);
  if (names.length === 0) return null;
  return new RegExp(
    `@(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`,
    'g'
  );
}

function parseSegments(text, allSubjects) {
  const source = String(text ?? '');
  const pattern = buildMentionPattern(allSubjects);
  const byId = new Map(allSubjects.filter(item => item.id).map(item => [String(item.id).toLowerCase(), item]));
  const parts = [];
  const parseNames = (chunk) => {
    if (!pattern) { if (chunk) parts.push({ kind: 'text', text: chunk }); return; }
    pattern.lastIndex = 0;
    let start = 0;
    for (const match of chunk.matchAll(pattern)) {
      if (match.index > start) parts.push({ kind: 'text', text: chunk.slice(start, match.index) });
      const name = match[0].slice(1);
      const subject = allSubjects.find(item => item.name === name);
      parts.push({ kind: 'mention', name, type: subject?._type ?? 'image' });
      start = match.index + match[0].length;
    }
    if (start < chunk.length) parts.push({ kind: 'text', text: chunk.slice(start) });
  };
  let start = 0;
  for (const match of source.matchAll(/@\[([^\]]+)\]/g)) {
    parseNames(source.slice(start, match.index));
    const subject = byId.get(match[1].toLowerCase());
    if (subject?.name) parts.push({ kind: 'mention', name: subject.name, type: subject._type || subject.type || 'char', token: match[0] });
    else parts.push({ kind: 'mention', name: '〔待确认主体〕', type: 'unknown', token: match[0] });
    start = match.index + match[0].length;
  }
  parseNames(source.slice(start));
  return parts;
}

function mentionTokenLength(node) {
  return node.dataset?.mentionToken?.length ?? (node.dataset?.mention?.length + 1);
}

function serializeEditor(el) {
  let out = '';
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      out += node.textContent;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.dataset?.mention) {
        // 所有提及统一序列化为 @名称
        out += node.dataset.mentionToken || `@${node.dataset.mention}`;
      } else if (node.tagName === 'BR') {
        out += '\n';
      } else {
        out += node.textContent;
      }
    }
  }
  return out;
}

function rebuildEditorDOM(el, text, allSubjects, typeOverrides = {}) {
  // typeOverrides: { [name]: type } 优先级最高，用于保留已知的正确类型
  const segs = parseSegments(text, allSubjects);
  el.innerHTML = '';
  for (const seg of segs) {
    if (seg.kind === 'text') {
      if (seg.text) el.appendChild(document.createTextNode(seg.text));
    } else {
      const type = typeOverrides[seg.name] ?? seg.type;
      const color = MENTION_TYPE_COLOR[type] ?? '#E2E24B';
      const span = document.createElement('span');
      span.dataset.mention = seg.name;
      if (seg.token) span.dataset.mentionToken = seg.token;
      span.dataset.mentionType = type;
      span.contentEditable = 'false';
      span.textContent = `@${truncateMentionName(seg.name)}`;
      span.title = `@${seg.name}`;
      span.style.cssText = [
        'display:inline-flex', 'align-items:center', 'padding:0 4px',
        'border-radius:4px', 'font-size:14px', 'line-height:21px',
        `background:${color}26`, `color:${color}`,
        `box-shadow:inset 0 0 0 1px ${color}33`,
        'vertical-align:middle', 'user-select:none', 'cursor:default',
      ].join(';');
      el.appendChild(span);
    }
  }
  if (!el.lastChild || el.lastChild.nodeType !== Node.TEXT_NODE) {
    el.appendChild(document.createTextNode(''));
  }
}

function getCaretOffset(el) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return 0;
  const range = sel.getRangeAt(0);
  const mentionLength = (node) => node.dataset?.mention
    ? mentionTokenLength(node)
    : node.textContent.length;

  // 光标落在编辑器容器本身时，startOffset 表示子节点索引；
  // 不能按“未匹配到节点”处理，否则会错误地返回文本末尾。
  if (range.startContainer === el) {
    return Array.from(el.childNodes)
      .slice(0, range.startOffset)
      .reduce((offset, node) => offset + mentionLength(node), 0);
  }

  let offset = 0;
  for (const node of el.childNodes) {
    if (node === range.startContainer || node.contains?.(range.startContainer)) {
      if (node.nodeType === Node.TEXT_NODE) offset += range.startOffset;
      else if (node.dataset?.mention) offset += mentionTokenLength(node);
      break;
    }
    offset += mentionLength(node);
  }
  return offset;
}

function setCaretOffset(el, targetOffset) {
  let remaining = targetOffset;
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) {
      const len = node.textContent.length;
      if (remaining <= len) {
        const range = document.createRange();
        range.setStart(node, remaining);
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
    } else if (node.dataset?.mention) {
      // 统一为 @名称 的长度
      const len = mentionTokenLength(node);
      if (remaining < len) {
        const range = document.createRange();
        range.setStartAfter(node);
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
    } else {
      const len = node.textContent.length;
      if (remaining <= len) {
        const range = document.createRange();
        range.setStart(node, 0);
        range.collapse(true);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        return;
      }
      remaining -= len;
    }
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

function locateEditorSelectionPoint(el, charOffset) {
  let remaining = charOffset;
  for (const node of el.childNodes) {
    const len = node.dataset?.mention
      ? mentionTokenLength(node)
      : node.nodeType === Node.TEXT_NODE
        ? node.textContent.length
        : node.tagName === 'BR'
          ? 1
          : node.textContent.length;
    if (remaining <= len) {
      return {
        node,
        offset: remaining,
        insideMention: Boolean(node.dataset?.mention),
        atEnd: false,
      };
    }
    remaining -= len;
  }
  return { node: el, offset: el.childNodes.length, insideMention: false, atEnd: true };
}

function setEditorSelection(el, startChar, endChar) {
  const start = locateEditorSelectionPoint(el, Math.max(0, startChar));
  const end = locateEditorSelectionPoint(el, Math.max(0, endChar));
  const range = document.createRange();
  if (start.atEnd) range.setStart(el, el.childNodes.length);
  else if (start.insideMention) range.setStartBefore(start.node);
  else range.setStart(start.node, start.offset);
  if (end.atEnd) range.setEnd(el, el.childNodes.length);
  else if (end.insideMention) range.setEndAfter(end.node);
  else range.setEnd(end.node, end.offset);
  const sel = window.getSelection();
  sel.removeAllRanges();
  sel.addRange(range);
}

// 展示态 DOM 与编辑态 DOM 不同，选中后切换到编辑态时按语义字符偏移恢复选区：
// 提及统一按 @名称 长度计算，普通文本按实际字符计算。
function getDisplaySelectionOffsets(container) {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  if (range.collapsed) return null;
  if (!container.contains(range.startContainer) || !container.contains(range.endContainer)) return null;

  const nodeLength = (node) => {
    if (node.dataset?.mentionLength) return Number(node.dataset.mentionLength);
    if (node.dataset?.mention) return mentionTokenLength(node);
    return node.textContent.length;
  };

  const locate = (root, target, targetOffset, baseOffset = 0) => {
    if (target === root) {
      let offset = baseOffset;
      for (let i = 0; i < targetOffset; i += 1) offset += nodeLength(root.childNodes[i]);
      return offset;
    }
    let offset = baseOffset;
    for (const node of root.childNodes) {
      if (node === target) {
        if (node.nodeType === Node.TEXT_NODE) return offset + targetOffset;
        if (node.dataset?.mentionLength) return offset + Number(node.dataset.mentionLength);
        if (node.dataset?.mention) return offset + mentionTokenLength(node);
        return offset + targetOffset;
      }
      if (node.nodeType === Node.ELEMENT_NODE && node.contains(target)) {
        if (node.dataset?.mentionLength) return offset + Number(node.dataset.mentionLength);
        return locate(node, target, targetOffset, offset);
      }
      offset += nodeLength(node);
    }
    return null;
  };

  const startChar = locate(container, range.startContainer, range.startOffset);
  const endChar = locate(container, range.endContainer, range.endOffset);
  if (startChar === null || endChar === null) return null;
  return { startChar: Math.min(startChar, endChar), endChar: Math.max(startChar, endChar) };
}

const PanelPromptInput = forwardRef(function PanelPromptInput({ value, onChange: onValueChange, referenceItems = [], plainTextMode = false }, ref) {
  // 原始文本、DOM与光标位置统一使用编号token，避免回调扩展长度后偏移。
  const onChange = onValueChange;
  function mentionToken(name, type, selected) {
    const matches = referenceItems.filter(item => item.name === name && (item._type || item.type) === type);
    const ids = [...new Set(matches.map(item => item.subjectId || item.subject_id || item.id).filter(Boolean))];
    const id = selected?.subjectId || selected?.subject_id || selected?.id || (ids.length === 1 ? ids[0] : null);
    return ['char','scene','prop'].includes(type) && id ? `@[${id}]` : `@${name}`;
  }
  const [focused, setFocused] = useState(false);
  const [hov, setHov] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null);
  const editorRef = useRef(null);
  const wrapRef = useRef(null);
  const composingRef = useRef(false);
  const suppressSyncRef = useRef(false);
  const allSubjectsRef = useRef([]);
  const typeOverridesRef = useRef({});
  const isBlurringRef = useRef(false);
  const pendingMentionRef = useRef(null); // { name, type } 等待编辑器挂载后插入
  const pendingCaretPointRef = useRef(null); // 展示态点击位置，切换编辑态后恢复光标
  const pendingSelectionRef = useRef(null); // 展示态选中文本，切换编辑态后恢复选区

  // 暴露 insertMention 方法，供外部（如参考视频卡片点击）调用
  useImperativeHandle(ref, () => ({
    insertMention(name, type) {
      if (plainTextMode) return;
      const el = editorRef.current;
      if (el) {
        // 编辑器已挂载，直接插入
        doInsertMention(el, name, type);
      } else {
        // 展示态，先记录 pending，触发 focused=true 后在 useEffect 中插入
        pendingMentionRef.current = { name, type };
        setFocused(true);
      }
    },
  }), [plainTextMode]);

  function doInsertMention(el, name, type) {
    if (plainTextMode) return;
    const caretOffset = getCaretOffset(el);
    const currentVal = serializeEditor(el);
    const before = currentVal.slice(0, caretOffset);
    const after = currentVal.slice(caretOffset);
    const token = mentionToken(name, type);
    const newVal = `${before}${token} ${after}`.slice(0, MAX_PROMPT_LEN);
    const newCaretOffset = Math.min(newVal.length, caretOffset + token.length + 1);
    const typeOverrides = { ...typeOverridesRef.current, [name]: type };
    typeOverridesRef.current = typeOverrides;
    onChange(newVal);
    suppressSyncRef.current = true;
    requestAnimationFrame(() => {
      if (!editorRef.current) return;
      suppressSyncRef.current = false;
      rebuildEditorDOM(editorRef.current, newVal, allSubjectsRef.current, typeOverrides);
      setCaretOffset(editorRef.current, newCaretOffset);
      editorRef.current.focus();
    });
  }

  const borderColor = focused ? 'rgba(45,195,225,0.60)' : hov ? 'rgba(255,255,255,0.20)' : 'rgba(255,255,255,0.08)';
  const outlineColor = focused ? 'rgba(45,195,225,0.12)' : '#00000080';
  const outlineWidth = focused ? '3px' : '1px';

  const allSubjects = referenceItems;
  allSubjectsRef.current = allSubjects;

  // 从当前 DOM 读出已确认的 name→type 映射，防止重建时因同名条目顺序问题丢失正确类型
  function readDOMTypes(el) {
    const map = {};
    for (const node of el.childNodes) {
      if (node.dataset?.mention && node.dataset?.mentionType) {
        map[node.dataset.mention] = node.dataset.mentionType;
      }
    }
    return map;
  }

  function syncToValue(el) {
    if (suppressSyncRef.current || isBlurringRef.current) {
      suppressSyncRef.current = false;
      return;
    }
    const caretOffset = getCaretOffset(el);
    // 把当前 DOM 里已有的类型合并进持久化 ref，防止 rebuild 时丢失
    const domTypes = readDOMTypes(el);
    typeOverridesRef.current = { ...typeOverridesRef.current, ...domTypes };
   const raw = serializeEditor(el);
   const clamped = raw.slice(0, MAX_PROMPT_LEN);
   if (plainTextMode) {
     const cleaned = clamped.replace(/@/g, '');
     el.textContent = cleaned;
     setCaretOffset(el, Math.min(caretOffset, cleaned.length));
     setMentionQuery(null);
     onChange(cleaned);
     return;
   }
    onChange(clamped);
   rebuildEditorDOM(el, clamped, allSubjects, typeOverridesRef.current);
    setCaretOffset(el, caretOffset);
    const textBefore = clamped.slice(0, caretOffset);
    const atIdx = textBefore.lastIndexOf('@');
    if (atIdx !== -1) {
      const fragment = textBefore.slice(atIdx + 1);
      if (!fragment.includes(' ') && !fragment.includes('\n')) {
        setMentionQuery(fragment);
        return;
      }
    }
    setMentionQuery(null);
  }

  useEffect(() => {
    if (focused && editorRef.current) {
      const el = editorRef.current;
      // 必须先 focus，否则 window.getSelection() 无法定位光标
      el.focus();
     if (plainTextMode) {
        const cleaned = (value || '').replace(/@/g, '');
        el.textContent = cleaned;
        if (pendingSelectionRef.current) {
          const selection = pendingSelectionRef.current;
          pendingSelectionRef.current = null;
          pendingCaretPointRef.current = null;
          setEditorSelection(el, selection.startChar, selection.endChar);
        } else {
          setCaretOffset(el, cleaned.length);
        }
        return;
      }
      rebuildEditorDOM(el, value, allSubjects, typeOverridesRef.current);
      // 展示态选中文本后切换编辑态：优先恢复选区，让 Delete/Backspace 可直接删除
      if (pendingSelectionRef.current) {
        const selection = pendingSelectionRef.current;
        pendingSelectionRef.current = null;
        pendingCaretPointRef.current = null;
        setEditorSelection(el, selection.startChar, selection.endChar);
        return;
      }
      // 若有待插入的 mention（点击卡片时编辑器还未挂载），在此消费
      if (pendingMentionRef.current) {
        const { name, type } = pendingMentionRef.current;
        pendingMentionRef.current = null;
        // 光标先移到末尾，再插入
        setCaretOffset(el, value.length);
        doInsertMention(el, name, type);
      } else {
        const point = pendingCaretPointRef.current;
        pendingCaretPointRef.current = null;
        if (point) {
          // 展示态切换为编辑态后，按首次点击的屏幕坐标恢复光标，避免默认落到段尾。
          const range = document.caretRangeFromPoint?.(point.x, point.y)
            || (() => {
              const caret = document.caretPositionFromPoint?.(point.x, point.y);
              if (!caret) return null;
              const nextRange = document.createRange();
              nextRange.setStart(caret.offsetNode, caret.offset);
              nextRange.collapse(true);
              return nextRange;
            })();
          if (range && (range.startContainer === el || el.contains(range.startContainer))) {
            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(range);
            return;
          }
        }
        setCaretOffset(el, value.length);
      }
    }
  }, [focused, plainTextMode]); // eslint-disable-line react-hooks/exhaustive-deps

  // 原生 beforeinput 监听：React 合成 onBeforeInput 无法 preventDefault，必须用原生事件
  useEffect(() => {
    if (!focused) return;
    const el = editorRef.current;
    if (!el) return;
    function nativeBeforeInput(e) {
      if (composingRef.current) return;
      const sel = window.getSelection();
      if (!sel || sel.rangeCount === 0) return;
      const range = sel.getRangeAt(0);
      for (const node of el.childNodes) {
        if (!node.dataset?.mention) continue;
        const nodeRange = document.createRange();
        nodeRange.selectNode(node);
        if (
          range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0 &&
          range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0
        ) {
          e.preventDefault();
          return;
        }
      }
    }
    el.addEventListener('beforeinput', nativeBeforeInput);
    return () => el.removeEventListener('beforeinput', nativeBeforeInput);
  }, [focused]);

  function handleKeyDown(e) {
    if (e.key === 'Escape') { setMentionQuery(null); return; }
    const el = editorRef.current;
    if (!el) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);

    if (e.key === 'Backspace' || e.key === 'Delete') {
      for (const node of el.childNodes) {
        if (!node.dataset?.mention) continue;
        const nodeRange = document.createRange();
        nodeRange.selectNode(node);
        const collapsed = range.collapsed;

        if (collapsed && e.key === 'Backspace') {
          const afterRange = document.createRange();
          afterRange.setStartAfter(node);
          afterRange.collapse(true);
          if (range.compareBoundaryPoints(Range.START_TO_START, afterRange) === 0) {
            e.preventDefault();
            const caretOffset = getCaretOffset(el) - (mentionTokenLength(node));
            node.remove();
            const raw = serializeEditor(el);
            onChange(raw.slice(0, MAX_PROMPT_LEN));
            rebuildEditorDOM(el, raw.slice(0, MAX_PROMPT_LEN), allSubjects);
            setCaretOffset(el, Math.max(0, caretOffset));
            setMentionQuery(null);
            return;
          }
        }
        if (collapsed && e.key === 'Delete') {
          const beforeRange = document.createRange();
          beforeRange.setStartBefore(node);
          beforeRange.collapse(true);
          if (range.compareBoundaryPoints(Range.START_TO_START, beforeRange) === 0) {
            e.preventDefault();
            const caretOffset = getCaretOffset(el);
            node.remove();
            const raw = serializeEditor(el);
            onChange(raw.slice(0, MAX_PROMPT_LEN));
            rebuildEditorDOM(el, raw.slice(0, MAX_PROMPT_LEN), allSubjects);
            setCaretOffset(el, caretOffset);
            setMentionQuery(null);
            return;
          }
        }
        if (!collapsed) {
          const inside =
            range.compareBoundaryPoints(Range.START_TO_END, nodeRange) > 0 &&
            range.compareBoundaryPoints(Range.END_TO_START, nodeRange) < 0;
          if (inside) {
            e.preventDefault();
            const caretOffset = getCaretOffset(el);
            range.deleteContents();
            const raw = serializeEditor(el);
            onChange(raw.slice(0, MAX_PROMPT_LEN));
            rebuildEditorDOM(el, raw.slice(0, MAX_PROMPT_LEN), allSubjects);
            setCaretOffset(el, Math.max(0, caretOffset));
            setMentionQuery(null);
            return;
          }
        }
      }
    }

    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      for (const node of el.childNodes) {
        if (!node.dataset?.mention) continue;
        if (e.key === 'ArrowLeft') {
          const afterRange = document.createRange();
          afterRange.setStartAfter(node);
          afterRange.collapse(true);
          if (range.collapsed && range.compareBoundaryPoints(Range.START_TO_START, afterRange) === 0) {
            e.preventDefault();
            const r = document.createRange();
            r.setStartBefore(node);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
            return;
          }
        } else {
          const beforeRange = document.createRange();
          beforeRange.setStartBefore(node);
          beforeRange.collapse(true);
          if (range.collapsed && range.compareBoundaryPoints(Range.START_TO_START, beforeRange) === 0) {
            e.preventDefault();
            const r = document.createRange();
            r.setStartAfter(node);
            r.collapse(true);
            sel.removeAllRanges();
            sel.addRange(r);
            return;
          }
        }
      }
    }
  }

  function handleInput() {
    if (composingRef.current || !focused) return;
    const el = editorRef.current;
    if (el) syncToValue(el);
  }

  function handlePaste(e) {
    // 只允许纯文本粘贴，剥除富文本样式（颜色、加粗等）
    e.preventDefault();
    const text = e.clipboardData?.getData('text/plain') ?? '';
    if (text) {
      document.execCommand('insertText', false, text);
    }
  }

  function handleCompositionStart() { composingRef.current = true; }
  function handleCompositionEnd() {
    composingRef.current = false;
    const el = editorRef.current;
    if (el && focused) syncToValue(el);
  }

  function handleBlur() {
    // 设置失焦标志，防止失焦过程中的 syncToValue 调用
    isBlurringRef.current = true;
    setFocused(false);
    setMentionQuery(null);
    // 在下一帧重置标志
    requestAnimationFrame(() => {
      isBlurringRef.current = false;
    });
  }

  function handleSelectMention(name, type, selected) {
    const el = editorRef.current;
    if (!el) return;
    const caretOffset = getCaretOffset(el);
    const currentValue = serializeEditor(el);
    const textBefore = currentValue.slice(0, caretOffset);
    const atIdx = textBefore.lastIndexOf('@');
    if (atIdx < 0 || /[\s[\]]/.test(textBefore.slice(atIdx + 1))) return;
    const before = currentValue.slice(0, atIdx);
    const after = currentValue.slice(caretOffset);
    const token = mentionToken(name, type, selected);
    const newVal = `${before}${token} ${after}`.slice(0, MAX_PROMPT_LEN);
    const newCaretOffset = Math.min(newVal.length, atIdx + token.length + 1);
    const typeOverrides = { ...readDOMTypes(el), [name]: type };

    onChange(newVal);
    setMentionQuery(null);
    suppressSyncRef.current = true;
    requestAnimationFrame(() => {
      if (!editorRef.current) return;
      suppressSyncRef.current = false;
      rebuildEditorDOM(editorRef.current, newVal, allSubjectsRef.current, typeOverrides);
      setCaretOffset(editorRef.current, newCaretOffset);
    });
  }

  const segments = parseSegments(value, allSubjects);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', alignSelf: 'stretch' }}>
      <span style={{ fontSize: '14px', lineHeight: '18px', color: 'rgba(255,255,255,0.60)', fontFamily: FONT }}>提示词</span>
      <div
        ref={wrapRef}
        onMouseEnter={() => setHov(true)}
        onMouseLeave={() => setHov(false)}
        style={{
          display: 'flex', flexDirection: 'column',
          backgroundColor: '#1D1E1E', borderRadius: '8px',
          border: `1px solid ${borderColor}`, outline: `${outlineWidth} solid ${outlineColor}`,
          padding: '9px 12px', minHeight: '120px', boxSizing: 'border-box',
          transition: 'border-color 0.10s',
          position: 'relative',
        }}
      >
        {focused ? (
          /* 编辑态：contenteditable，mention span 为 contentEditable=false 原子 */
          <div
            key="editor"
            ref={editorRef}
            contentEditable
            suppressContentEditableWarning
            onFocus={() => setFocused(true)}
            onBlur={handleBlur}
            onKeyDown={handleKeyDown}
            onInput={handleInput}
            onPaste={handlePaste}
            onCompositionStart={handleCompositionStart}
            onCompositionEnd={handleCompositionEnd}
            data-placeholder={plainTextMode ? '描述画面内容、风格、镜头…' : '描述画面内容、风格、镜头… 输入 @ 引入角色/场景/道具'}
            style={{
              flex: 1, outline: 'none', background: 'transparent',
              fontSize: '14px', lineHeight: '21px', color: '#FFFFFF', caretColor: '#2DC3E1',
              fontFamily: FONT, wordBreak: 'break-all', whiteSpace: 'pre-wrap',
              overflowY: 'auto', boxSizing: 'border-box',
            }}
            className="[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-[rgba(255,255,255,0.30)] [&:empty]:before:pointer-events-none"
          />
        ) : (
          /* 展示态：渲染 value 字符串，\n 由 pre-wrap 自动换行，mention 高亮 */
          <div
            key="display"
            onMouseDown={(event) => {
              // 只记录点击位置，不在 mousedown 阶段切换 DOM；否则编辑态替换展示态后，
              // 浏览器会取消后续 click，导致输入框无法获得焦点。
              pendingCaretPointRef.current = { x: event.clientX, y: event.clientY };
            }}
            onMouseUp={(event) => {
              if (event.button !== 0) return;
              const selection = getDisplaySelectionOffsets(event.currentTarget);
              if (selection) {
                pendingSelectionRef.current = selection;
                setFocused(true);
              }
            }}
            onClick={() => setFocused(true)}
            style={{
              flex: 1, overflow: 'hidden',
              fontSize: '14px', lineHeight: '21px', fontFamily: FONT,
              wordBreak: 'break-all', whiteSpace: 'pre-wrap',
              cursor: 'text',
              color: value ? '#FFFFFF' : 'rgba(255,255,255,0.30)',
            }}
          >
            {value === ''
              ? (plainTextMode ? '描述画面内容、风格、镜头…' : '描述画面内容、风格、镜头… 输入 @ 引入角色/场景/道具')
             : plainTextMode
                ? (value || '').replace(/@/g, '')
                : segments.map((seg, i) => seg.kind === 'mention'
                  ? <span key={i} data-mention-length={seg.token?.length ?? seg.name.length + 1}><SubjectTag name={seg.name} type={seg.type} /></span>
                  : <span key={i}>{seg.text}</span>)}
          </div>
        )}
<PromptCharacterCount value={value} maxLength={MAX_PROMPT_LEN} />
      </div>
      {!plainTextMode && mentionQuery !== null && (
        <ReferenceMentionDropdown
          referenceItems={allSubjects}
          query={mentionQuery}
          onSelect={handleSelectMention}
          onClose={() => setMentionQuery(null)}
          triggerRef={wrapRef}
        />
      )}
    </div>
  );
});

export default PanelPromptInput;
