import { useRef, useState } from 'react';
import TextField from './TextField';
import { NAME_HINT, NAME_MAX_LENGTH, normalizeName, validateName } from '../../utils/nameRules';

/** 只在用户编辑后规范名称，打开编辑器时保留历史原文。 */
export default function NameField({ inline, compact, inputRef, maxLength = NAME_MAX_LENGTH, value = '', onChange, onBlur, onCompositionStart, onCompositionEnd, error, errorMsg, ...props }) {
  const composing = useRef(false);
  const [candidate, setCandidate] = useState(null);
  const emit = event => {
    const next = normalizeName(event.target.value, maxLength);
    onChange?.({ ...event, target: { ...event.target, value: next } });
  };
  const validationError = value ? validateName(value, maxLength) : '';
  const handlers = {
    value: candidate ?? value,
    onChange: event => composing.current ? setCandidate(event.target.value) : emit(event),
    onCompositionStart: event => { composing.current = true; onCompositionStart?.(event); },
    onCompositionEnd: event => { composing.current = false; setCandidate(null); emit(event); onCompositionEnd?.(event); },
    onBlur: event => { if (!composing.current) onBlur?.(event); },
    onKeyDown: event => {
      if (composing.current || event.nativeEvent.isComposing || event.keyCode === 229) return;
      props.onKeyDown?.(event);
    },
  };
  const counter = <span title={NAME_HINT} className={`ml-1 shrink-0 whitespace-nowrap text-[12px] ${validationError ? 'text-status-wrong' : 'text-text-hint'}`}>{Array.from(value).length}/{maxLength}</span>;
  if (inline) return <><input ref={inputRef} title={NAME_HINT} {...props} {...handlers} />{counter}</>;
  return <TextField {...props} {...handlers} inputRef={inputRef} suffix={counter} title={NAME_HINT}
    error={Boolean(error || validationError)} errorMsg={compact ? undefined : errorMsg || validationError} />;
}
