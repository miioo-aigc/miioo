import { useEffect, useId, useState } from 'react';
import { createPortal } from 'react-dom';
import { Ellipsis, Trash2 } from 'lucide-react';
import DropdownMenu from '../ui/DropdownMenu';
import ConfirmDialog from '../ConfirmDialog';

export default function CreationTurnMenu({ turn, onDelete }) {
  const trigger = useId();
  const [menu, setMenu] = useState(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [menu]);
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onDelete(turn);
      setConfirm(false);
    } catch (cause) {
      setError(cause.code === 'TURN_ACTIVE' ? '本批次仍在生成，请稍后再试。' : '删除未确认，请刷新会话后重试。');
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" id={trigger} title="更多操作" aria-label="本批次更多操作" aria-haspopup="menu" aria-expanded={Boolean(menu)}
      className="ml-2 inline-flex h-5 w-5 cursor-pointer items-center justify-center align-middle text-white/40 hover:text-white focus-visible:text-white"
      onClick={event => setMenu(menu ? null : event.currentTarget.getBoundingClientRect())}>
      <Ellipsis size={16} />
    </button>
    {menu && createPortal(<DropdownMenu triggerSelector={`[id="${trigger}"]`} onClose={() => setMenu(null)}
      width="max-content" className="whitespace-nowrap"
      style={{ position: 'fixed', zIndex: 120, bottom: 'auto', right: 'auto', left: Math.max(8, Math.min(menu.left, window.innerWidth - 186)), top: menu.bottom + 68 > window.innerHeight ? menu.top - 60 : menu.bottom + 4 }}
      items={[{ key: 'delete', label: '删除本次创作', color: '#FFFFFF', dangerOnHover: true, icon: <Trash2 size={16} />,
        onClick: () => { setError(''); setConfirm(true); } }]} />, document.body)}
    {confirm && <ConfirmDialog manageFocus busy={busy} title="删除本次创作？" confirmText="确认删除"
      onCancel={() => { if (!busy) setConfirm(false); }} onConfirm={remove}>
      <p className="text-font-size-14 leading-relaxed text-white/80">删除后无法恢复，资产库中的生成历史不受影响。</p>
      {error && <p role="alert" className="text-font-size-12 text-text-alert">{error}</p>}
    </ConfirmDialog>}
  </>;
}
