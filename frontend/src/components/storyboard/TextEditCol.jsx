import { useRef, useState } from 'react';
import SubjectMentionText from './SubjectMentionText';

/**
 * @file TextEditCol.jsx
 * @structure-index
 *
 * ─── 文本编辑组件 ─────────────────────────────────────────────────
 *   EditableText  单值点击编辑、失焦提交和 Escape 取消
 *   TextEditCol   光影/环境音等文本编辑列的布局容器
 *
 * ─── 依赖边界 ─────────────────────────────────────────────────────
 *   通过属性接收文本和主体索引；不读取页面状态、API、
 *   Store 或页面闭包。文本值的持久化由 StoryboardPage 继续负责。
 *
 * ─── 更新记录 ─────────────────────────────────────────────────────
 *   2026-12-14  同一textarea保留光标和选区，不在激活时替换DOM节点
 *   2026-12-14  编辑态正文颜色保持与默认正文一致
 *   2026-07-15  从 StoryboardPage 抽离可编辑文本和文本编辑列
 */

function EditableText({ value, onChange, placeholder = '点击编辑…', style = {} }) {
  const [editing, setEditing] = useState(false);
  const shiftAnchorRef = useRef(null);
  const [draftState, setDraftState] = useState({ sourceValue: value, draft: value });
  const draft = draftState.sourceValue === value ? draftState.draft : value;

  function activate() {
    setEditing(true);
    setDraftState({ sourceValue: value, draft: value });
  }

  function commit() {
    if (!editing) return;
    setEditing(false);
    if (draft !== value) onChange?.(draft);
  }

  return (
      <textarea
        onFocus={activate}
        onMouseDown={(event) => {
          const input = event.currentTarget;
          shiftAnchorRef.current = event.button === 0 && event.shiftKey
            ? (input.selectionDirection === 'backward' ? input.selectionEnd : input.selectionStart) : null;
          event.stopPropagation();
        }}
        onClick={(event) => {
          const input = event.currentTarget;
          const anchor = shiftAnchorRef.current;
          if (event.shiftKey && anchor !== null) {
            const focus = input.selectionDirection === 'backward' ? input.selectionStart : input.selectionEnd;
            input.setSelectionRange(Math.min(anchor, focus), Math.max(anchor, focus), focus < anchor ? 'backward' : 'forward');
          }
          shiftAnchorRef.current = null;
          event.stopPropagation();
        }}
        data-storyboard-row-interactive="true"
        placeholder={placeholder}
        draggable={false}
        value={(editing ? draft : value) ?? String()}
        onChange={(event) => setDraftState({ sourceValue: value, draft: event.target.value })}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setEditing(false);
            setDraftState({ sourceValue: value, draft: value });
          }
        }}
        style={{
          width: '100%',
          flex: 1,
          minHeight: 0,
          resize: 'none',
          userSelect: 'text',
          WebkitUserSelect: 'text',
          background: editing ? 'rgba(255,255,255,0.04)' : 'transparent',
          border: editing ? '1px solid rgba(45,195,225,0.60)' : 'none',
          borderRadius: '4px',
          padding: 0,
          fontSize: '14px',
          lineHeight: '20px',
          color: 'rgba(255,255,255,0.80)',
          outline: 'none',
          fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif',
          boxSizing: 'border-box',
          ...style,
        }}
      />
    );
}

export { EditableText };

export default function TextEditCol({ label, value, onChange, subjects, subjectsById, isLast = false }) {
  return (
    <div style={{
      width: '10%',
      minWidth: '180px',
      display: 'flex',
      flexDirection: 'column',
      gap: '8px',
      padding: '12px',
      borderRight: isLast ? 'none' : '1px solid rgba(255,255,255,0.08)',
      overflow: 'hidden',
      alignSelf: 'stretch',
    }}>
      <span style={{ fontSize: '12px', color: 'rgba(255,255,255,0.60)', fontFamily: '"Alibaba PuHuiTi 2.0", system-ui, sans-serif', flex: '0 1 auto', height: '20px', display: 'flex', justifyContent: 'flex-start', alignItems: 'center' }}>
        {label}
      </span>
      <SubjectMentionText
        subjects={subjects}
        subjectsById={subjectsById}
        allowMentionPicker
        plainMentions
        value={value}
        onChange={onChange}
      />
    </div>
  );
}
