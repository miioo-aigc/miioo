/** 新建音色资料第一步；后续录音流程通过 onNext 接入。 */
import NameField from '../ui/NameField';
import { useEffect, useRef, useState } from 'react';
import { Button, TextField } from '../ui';
import customTagIcon from '../../assets/custom-voice-tag.svg';
import CreationVoiceRecordingStep from './CreationVoiceRecordingStep';
const TAGS = ['影视配音', '电台播音', '广告营销', '沉稳独白', '智能客服'];
export default function CreationNewVoiceModal({ onClose, onNext }) {
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [tags, setTags] = useState([]);
  const [customTags, setCustomTags] = useState([]);
  const [custom, setCustom] = useState(null);
  const [error, setError] = useState(false);
  const [recordingStep, setRecordingStep] = useState(false);
  const dialogRef = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.querySelector('input')?.focus();
    return () => { if (previous?.isConnected) previous.focus(); };
  }, []);
  const addCustom = () => {
    const value = custom?.trim();
    if (value) {
      if (!TAGS.includes(value) && !customTags.includes(value) && customTags.length < 8) {
        setCustomTags((items) => [...items, value]);
      }
      if (TAGS.includes(value) || customTags.includes(value) || customTags.length < 8) {
        setTags((items) => items.includes(value) ? items : [...items, value]);
      }
    }
    setCustom(null);
  };
  return <div style={{ position: 'absolute', inset: 0, zIndex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }} onKeyDown={(event) => {
    event.stopPropagation();
    if (event.key === 'Escape' && !event.nativeEvent.isComposing) { event.preventDefault(); onClose(); }
    if (event.key === 'Tab') {
      const controls = [...dialogRef.current.querySelectorAll('button:not(:disabled), input, textarea')];
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === controls.at(-1)) { event.preventDefault(); controls[0]?.focus(); }
    }
  }}>
    <section ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="new-voice-title" className="flex flex-col rounded-[20px] border border-stroke-normal bg-surface-card text-text-primary" style={{ width: '600px', height: '500px', maxWidth: '100%', maxHeight: 'calc(100dvh - 48px)', padding: '24px', boxSizing: 'border-box', overflowY: 'auto' }}>
      <header className="flex items-center justify-between" style={{ marginBottom: '24px' }}>
        <h2 id="new-voice-title" style={{ margin: 0, fontSize: '16px', lineHeight: '20px' }}>新建音色</h2>
        <Button variant="link" aria-label="关闭新建音色" onClick={onClose} contentClassName="!text-text-secondary !text-[24px]">×</Button>
      </header>
      {recordingStep ? <CreationVoiceRecordingStep metadata={{ name: name.trim(), notes: notes.trim(), tags }} onCancel={onClose} onGenerate={onNext} /> : <>
      <div className="flex flex-col" style={{ gap: '16px' }}>
        <NameField label="音色名称" value={name} placeholder="请输入音色名称" error={error} errorMsg={error ? '请输入音色名称' : undefined} onChange={(event) => { setName(event.target.value); setError(false); }} />
        <TextField deferCompositionCounter label="备注" value={notes} maxLength={200} hideCounter multiline height="70px" placeholder="选填" onChange={(event) => setNotes(event.target.value)} />
        <div>
          <div className="text-text-secondary" style={{ fontSize: '14px', lineHeight: '20px', marginBottom: '8px' }}>请选择标签</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            {TAGS.map((tag) => <Button key={tag} variant="secondary" aria-pressed={tags.includes(tag)} onClick={() => setTags((items) => items.includes(tag) ? items.filter((item) => item !== tag) : [...items, tag])} className="!shadow-none" contentClassName="!text-[12px]" style={{ height: '32px', padding: '0 16px', cursor: 'pointer', border: `1px dashed ${tags.includes(tag) ? 'var(--color-brand-main)' : 'var(--color-stroke-normal)'}`, background: tags.includes(tag) ? 'rgba(45,195,225,0.10)' : undefined }}>{tag}</Button>)}
              {customTags.map((tag) => <div key={tag} className="group/tag" style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Button variant="secondary" className="!shadow-none" aria-pressed={tags.includes(tag)} contentClassName="!text-[12px]" style={{ height: '32px', padding: '0 16px', cursor: 'pointer', border: `1px dashed ${tags.includes(tag) ? 'var(--color-brand-main)' : 'var(--color-stroke-normal)'}`, background: tags.includes(tag) ? 'rgba(45,195,225,0.10)' : undefined }} onClick={() => setTags((items) => items.includes(tag) ? items.filter((item) => item !== tag) : [...items, tag])}>{tag}</Button>
                <Button variant="link" className="invisible group-hover/tag:visible group-focus-within/tag:visible !absolute !right-[-5px] !top-[-5px] !size-[16px] !rounded-[4px] !bg-[#090909]" aria-label={`删除自定义标签${tag}`} contentClassName="!text-text-secondary !text-[14px] !leading-[16px]" onClick={() => { setCustomTags((items) => items.filter((item) => item !== tag)); setTags((items) => items.filter((item) => item !== tag)); }}>×</Button>
              </div>)}
            {custom !== null ? <TextField deferCompositionCounter autoFocus aria-label="自定义标签" value={custom} wrapperStyle={{ width: '180px', maxWidth: '100%' }} maxLength={12} onChange={(event) => setCustom(event.target.value)} onBlur={addCustom} /> : <Button variant="secondary" className="!shadow-none" disabled={customTags.length >= 8} title={customTags.length >= 8 ? '最多添加8个自定义标签' : undefined} icon={<img src={customTagIcon} alt="" width={16} height={16} />} onClick={() => setCustom('')} contentClassName="!text-[12px]" style={{ height: '32px', padding: '0 16px', borderStyle: 'dashed', cursor: 'pointer' }}>自定义</Button>}
          </div>
        </div>
      </div>
      <footer className="flex justify-end" style={{ gap: '12px', marginTop: 'auto', paddingTop: '24px' }}>
        <Button variant="secondary" onClick={onClose}>取消</Button>
        <Button variant="primary" onClick={() => { if (!name.trim()) { setError(true); return; } setRecordingStep(true); }}>下一步</Button>
      </footer>
      </>}
    </section>
  </div>;
}
