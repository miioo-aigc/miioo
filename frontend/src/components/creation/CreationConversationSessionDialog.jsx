import { useState } from 'react';
import ConfirmDialog from '../ConfirmDialog';

/** Mounted per operation so pending/error never leak into another dialog. */
export default function CreationConversationSessionDialog({ action, management, onClose, onComplete }) {
  const [title, setTitle] = useState(action.session.title || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return <ConfirmDialog manageFocus busy={busy} title={action.kind === 'rename' ? '重命名' : '删除会话'}
    description={action.kind === 'delete' ? '删除后无法恢复，会话中的生成结果仍保留在资产中。确定删除？' : undefined}
    confirmText={action.kind === 'rename' ? '保存' : '删除'} onCancel={onClose}
    onConfirm={async () => {
      if (busy) return;
      setBusy(true); setError('');
      try {
        const success = action.kind === 'rename' ? await management.rename(action.session, title) : await management.delete(action.session);
        if (success) { onComplete(action); onClose(); }
      } catch (caught) { setError(caught.message); } finally { setBusy(false); }
    }}>
    {action.kind === 'rename' && <input aria-label="对话名称" value={title} disabled={busy} maxLength={100}
      onChange={(event) => setTitle(event.target.value)} className="w-full rounded-[8px] border border-stroke-normal bg-surface-card px-[12px] py-[8px] text-text-primary" />}
    {error && <p role="alert" className="text-font-size-12 text-text-alert">{error}</p>}
  </ConfirmDialog>;
}
