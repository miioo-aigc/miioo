import NameField from '../ui/NameField';
import { validateName } from '../../utils/nameRules';
import { useState } from 'react';
import ConfirmDialog from '../ConfirmDialog';

/** Mounted per operation so pending/error never leak into another dialog. */
export default function CreationConversationSessionDialog({ action, management, onClose, onComplete }) {
  const [title, setTitle] = useState(action.session.title || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <ConfirmDialog manageFocus busy={busy} title={action.kind === 'rename' ? '重命名' : '删除会话'}
    description={action.kind === 'delete' ? '删除会话后无法恢复，也不会进入资产回收站。成功生成的结果、已保存到我的资产的副本，以及其他任务已建立引用的素材会保留。仅在此会话直接上传、未另存或被其他地方引用的素材将无法找回。确定删除？' : undefined}
    confirmText={action.kind === 'rename' ? '保存' : '删除'} onCancel={onClose}
    onConfirm={async () => {
      if (busy) return;
      if (action.kind === 'rename' && validateName(title)) { setError(validateName(title)); return; }
      setBusy(true); setError('');
      try {
        const success = action.kind === 'rename' ? await management.rename(action.session, title) : await management.delete(action.session);
        if (success) { onComplete(action); onClose(); }
      } catch (caught) { setError(caught.message); } finally { setBusy(false); }
    }}>
    {action.kind === 'rename' && <NameField aria-label="对话名称" value={title} disabled={busy}
      onChange={(event) => { setTitle(event.target.value); setError(''); }} />}
    {error && <p role="alert" className="text-font-size-12 text-text-alert">{error}</p>}
  </ConfirmDialog>;
}
