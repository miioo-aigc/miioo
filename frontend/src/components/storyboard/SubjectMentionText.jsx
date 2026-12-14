/**
 * @file SubjectMentionText.jsx
 *
 * 分镜文本的主体提及展示与原子标签编辑器。
 * 数据态始终保持后端原值 `@[<subjectId>]`，仅在展示和编辑节点上按主体表映射名称与颜色。
 */
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import {
  findActiveMentionQuery,
  parseDramaSubjectMentions,
  serializeSubjectMentionEditor,
} from '../../utils/DramaSubjectMentions.js';
import { MENTION_TYPE_COLOR } from './PanelPromptConstants';
import { SubjectTag } from './PanelPromptPrimitives';
import ReferenceMentionDropdown from './ReferenceMentionDropdown';

const FONT = '"Alibaba PuHuiTi 2.0", system-ui, sans-serif';

function truncateMentionName(name, maxLength = 10) {
  const chars = Array.from(String(name ?? ''));
  return chars.length > maxLength ? `${chars.slice(0, maxLength).join('')}…` : chars.join('');
}

function createMentionSpan({ id, name, type }, plainMentions = false) {
  const color = MENTION_TYPE_COLOR[type] ?? MENTION_TYPE_COLOR.char;
  const span = document.createElement('span');
  span.dataset.subjectId = id;
  span.dataset.mentionName = name;
  span.dataset.mentionType = type;
  span.contentEditable = 'false';
  span.textContent = plainMentions ? name : `@${truncateMentionName(name)}`;
  span.title = plainMentions ? name : `@${name}`;
  span.style.cssText = [
    'display:inline-flex', 'align-items:center', 'padding:0 4px',
    'border-radius:4px', 'font-size:14px', 'line-height:20px',
    `background:${color}26`, `color:${color}`,
    `box-shadow:inset 0 0 0 1px ${color}33`,
    'vertical-align:middle', 'user-select:none', 'cursor:default',
  ].join(';');
  if (plainMentions) span.style.cssText = "color:inherit;font:inherit;user-select:text;cursor:text";
  return span;
}

function buildEditorDOM(el, value, subjectsById, plainMentions) {
  el.innerHTML = '';
  const segments = parseDramaSubjectMentions(value, subjectsById);
  for (const seg of segments) {
    if (seg.kind === 'mention') {
      el.appendChild(createMentionSpan(seg, plainMentions));
    } else if (seg.text) {
      el.appendChild(document.createTextNode(seg.text));
    }
  }
  if (!el.lastChild || el.lastChild.nodeType !== Node.TEXT_NODE) {
    el.appendChild(document.createTextNode(''));
  }
}

function collapseSelectionTo(node, offset) {
  const selection = window.getSelection();
  if (!selection) return;
  const range = document.createRange();
  range.setStart(node, offset);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

function placeCaretAtPointOrEnd(el, point) {
  if (point) {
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
      if (selection) {
        selection.removeAllRanges();
        selection.addRange(range);
        return;
      }
    }
  }
  if (el.lastChild?.nodeType === Node.TEXT_NODE) {
    collapseSelectionTo(el.lastChild, el.lastChild.textContent.length);
    return;
  }
  const range = document.createRange();
  range.selectNodeContents(el);
  range.collapse(false);
  const selection = window.getSelection();
  if (selection) {
    selection.removeAllRanges();
    selection.addRange(range);
  }
}

function findAdjacentMention(node, direction) {
  let current = node;
  while (current && current.nodeType === Node.TEXT_NODE && current.textContent === '') {
    current = direction === 'before' ? current.previousSibling : current.nextSibling;
  }
  return current?.dataset?.subjectId ? current : null;
}

function adjacentMention(range, direction) {
  const { startContainer, startOffset } = range;
  if (startContainer.nodeType === Node.TEXT_NODE) {
    if (direction === 'before' && startOffset === 0) {
      return findAdjacentMention(startContainer.previousSibling, 'before');
    }
    if (direction === 'after' && startOffset === startContainer.textContent.length) {
      return findAdjacentMention(startContainer.nextSibling, 'after');
    }
    return null;
  }
  if (startContainer.nodeType === Node.ELEMENT_NODE) {
    const index = direction === 'before' ? startOffset - 1 : startOffset;
    return findAdjacentMention(startContainer.childNodes[index], direction);
  }
  return null;
}

export function SubjectMentionContent({ value, subjectsById, placeholder = '', plainMentions = false }) {
  const segments = parseDramaSubjectMentions(value, subjectsById);
  if (segments.length === 0) return placeholder;
  return segments.map((seg, index) => (
    seg.kind === 'mention'
      ? (plainMentions ? <span key={`${seg.id}-${index}`}>{seg.name}</span> : <SubjectTag key={`${seg.id}-${index}`} name={seg.name} type={seg.type} />)
      : <span key={index}>{seg.text}</span>
  ));
}

export default function SubjectMentionText({
  value = '',
  onChange,
  subjects = [],
  subjectsById,
  allowMentionPicker = false,
  plainMentions = false,
  readOnly = false,
  placeholder = '点击编辑…',
  style = {},
}) {
  const [editing, setEditing] = useState(false);
  const [mentionQuery, setMentionQuery] = useState(null);
  const editorRef = useRef(null);
  const composingRef = useRef(false);
  const cancelledRef = useRef(false);
  const pendingCaretPointRef = useRef(null);
  const mentionAnchorRef = useRef(null);

  const mentionItems = useMemo(() => (
    allowMentionPicker
      ? subjects
        .filter((subject) => subject?.id && subject?.name)
        .map((subject) => ({ id: subject.id, name: subject.name, _type: subject.type || 'char' }))
      : []
  ), [allowMentionPicker, subjects]);

  const initializeEditor = useEffectEvent((el) => {
    cancelledRef.current = false;
    mentionAnchorRef.current = null;
    buildEditorDOM(el, value, subjectsById, plainMentions);
    el.focus();
    placeCaretAtPointOrEnd(el, pendingCaretPointRef.current);
    pendingCaretPointRef.current = null;
  });

  useEffect(() => {
    if (!editing || !editorRef.current) return;
    initializeEditor(editorRef.current);
  }, [editing]);

  function refreshMentionQuery(el) {
    if (!allowMentionPicker || !el) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) {
      mentionAnchorRef.current = null;
      setMentionQuery(null);
      return;
    }
    const range = selection.getRangeAt(0);
    if (!range.collapsed || range.startContainer.nodeType !== Node.TEXT_NODE || !el.contains(range.startContainer)) {
      mentionAnchorRef.current = null;
      setMentionQuery(null);
      return;
    }
    const active = findActiveMentionQuery(range.startContainer.textContent.slice(0, range.startOffset));
    if (!active) {
      mentionAnchorRef.current = null;
      setMentionQuery(null);
      return;
    }
    mentionAnchorRef.current = { node: range.startContainer, start: active.start, end: range.startOffset };
    setMentionQuery(active.query);
  }

  function handleSelectMention(name, type, item) {
    const el = editorRef.current;
    const anchor = mentionAnchorRef.current;
    if (!el || !anchor || !item?.id || !el.contains(anchor.node)) {
      setMentionQuery(null);
      return;
    }
    const text = anchor.node.textContent ?? '';
    const before = text.slice(0, anchor.start);
    const after = text.slice(anchor.end);
    const parent = anchor.node.parentNode;
    if (!parent) {
      setMentionQuery(null);
      return;
    }
    if (before) parent.insertBefore(document.createTextNode(before), anchor.node);
    const span = createMentionSpan({ id: item.id, name: item.name ?? name, type: item._type ?? type ?? 'char' }, plainMentions);
    parent.insertBefore(span, anchor.node);
    const afterNode = document.createTextNode(after);
    parent.insertBefore(afterNode, anchor.node);
    parent.removeChild(anchor.node);
    mentionAnchorRef.current = null;
    setMentionQuery(null);
    el.focus();
    collapseSelectionTo(afterNode, 0);
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape') {
      event.preventDefault();
      if (mentionQuery !== null) {
        mentionAnchorRef.current = null;
        setMentionQuery(null);
        return;
      }
      cancelledRef.current = true;
      mentionAnchorRef.current = null;
      setEditing(false);
      return;
    }
    const el = editorRef.current;
    const selection = window.getSelection();
    if (!el || !selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!range.collapsed) return;

    if (event.key === 'Backspace') {
      const target = adjacentMention(range, 'before');
      if (target) {
        event.preventDefault();
        target.remove();
        refreshMentionQuery(el);
      }
      return;
    }
    if (event.key === 'Delete') {
      const target = adjacentMention(range, 'after');
      if (target) {
        event.preventDefault();
        target.remove();
        refreshMentionQuery(el);
      }
      return;
    }
    if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.key === 'ArrowLeft') {
      const target = adjacentMention(range, 'before');
      if (target) {
        event.preventDefault();
        const prev = target.previousSibling;
        if (prev?.nodeType === Node.TEXT_NODE) {
          collapseSelectionTo(prev, prev.textContent.length);
        } else {
          const nextRange = document.createRange();
          nextRange.setStartBefore(target);
          nextRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(nextRange);
        }
      }
      return;
    }
    if (event.key === 'ArrowRight') {
      const target = adjacentMention(range, 'after');
      if (target) {
        event.preventDefault();
        const next = target.nextSibling;
        if (next?.nodeType === Node.TEXT_NODE) {
          collapseSelectionTo(next, 0);
        } else {
          const nextRange = document.createRange();
          nextRange.setStartAfter(target);
          nextRange.collapse(true);
          selection.removeAllRanges();
          selection.addRange(nextRange);
        }
      }
    }
  }

  function handlePaste(event) {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain') ?? '';
    if (!text) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    range.deleteContents();
    const textNode = document.createTextNode(text);
    range.insertNode(textNode);
    collapseSelectionTo(textNode, textNode.textContent.length);
    refreshMentionQuery(editorRef.current);
  }

  function handleBlur() {
    const el = editorRef.current;
    const cancelled = cancelledRef.current;
    cancelledRef.current = false;
    mentionAnchorRef.current = null;
    setMentionQuery(null);
    setEditing(false);
    if (cancelled || !el) return;
    const nextValue = serializeSubjectMentionEditor(el);
    if (nextValue !== String(value ?? '')) onChange?.(nextValue);
  }

  if (editing) {
    return (
      <>
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          onInput={() => { if (!composingRef.current) refreshMentionQuery(editorRef.current); }}
          onCompositionStart={() => { composingRef.current = true; }}
          onCompositionEnd={() => {
            composingRef.current = false;
            refreshMentionQuery(editorRef.current);
          }}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onBlur={handleBlur}
          data-placeholder={placeholder}
          style={{
            width: '100%',
            flex: 1,
            minHeight: 0,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(45,195,225,0.60)',
            borderRadius: '4px',
            padding: '4px 6px',
            fontSize: '14px',
            lineHeight: '20px',
            color: 'rgba(255,255,255,0.80)',
            outline: 'none',
            fontFamily: FONT,
            wordBreak: 'break-all',
            whiteSpace: 'pre-wrap',
            overflowY: 'auto',
            boxSizing: 'border-box',
            ...style,
          }}
          className="[&:empty]:before:content-[attr(data-placeholder)] [&:empty]:before:text-[rgba(255,255,255,0.30)] [&:empty]:before:pointer-events-none"
        />
        {allowMentionPicker && mentionQuery !== null && mentionItems.length > 0 && (
          <ReferenceMentionDropdown
            referenceItems={mentionItems}
            query={mentionQuery}
            onSelect={handleSelectMention}
            onClose={() => {
              mentionAnchorRef.current = null;
              setMentionQuery(null);
            }}
            triggerRef={editorRef}
          />
        )}
      </>
    );
  }

  return (
    <div
      onMouseDown={(event) => {
        if (!readOnly) pendingCaretPointRef.current = { x: event.clientX, y: event.clientY };
      }}
      onClick={() => {
        if (!readOnly) setEditing(true);
      }}
      style={{
        flex: 1,
        minHeight: 0,
        fontSize: '14px',
        lineHeight: '20px',
        color: value ? 'rgba(255,255,255,0.80)' : 'rgba(255,255,255,0.30)',
        cursor: readOnly ? 'default' : 'text',
        wordBreak: 'break-all',
        whiteSpace: 'pre-wrap',
        overflowY: 'auto',
        fontFamily: FONT,
        ...style,
      }}
    >
      <SubjectMentionContent plainMentions={plainMentions} value={value} subjectsById={subjectsById} placeholder={placeholder} />
    </div>
  );
}
