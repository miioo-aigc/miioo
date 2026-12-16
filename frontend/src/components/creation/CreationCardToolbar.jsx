import { Children, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import DropdownMenu from '../ui/DropdownMenu';
import CreationCardActionButton from './CreationCardActionButton';

/** Card actions share one surface; overflow actions reuse the same callbacks and icons. */
export default function CreationCardToolbar({ compactAudio = false, children, visible }) {
  const ref = useRef(null);
  const [capacity, setCapacity] = useState(1);
  const [menu, setMenu] = useState(null);
  const actions = Children.toArray(children);
  useLayoutEffect(() => {
    const card = ref.current.parentElement;
    const observer = new ResizeObserver(() => {
      setCapacity(Math.max(1, Math.floor((card.clientWidth * 0.8 - 8 + 4) / 32)));
      setMenu(null);
    });
    observer.observe(card);
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('resize', close);
    window.addEventListener('scroll', close, true);
    return () => {
      window.removeEventListener('resize', close);
      window.removeEventListener('scroll', close, true);
    };
  }, [menu]);
  const count = actions.length > capacity ? Math.max(0, capacity - 1) : actions.length;
  const overflow = actions.slice(count);
  return <div ref={ref} onClick={(event) => event.stopPropagation()} style={{ position: 'absolute', bottom: compactAudio ? '10px' : '8px', right: compactAudio ? '8px' : '8px', width: (count + (overflow.length > 0 ? 1 : 0)) * 32 + 4, maxWidth: compactAudio ? 'calc(100% - 68px)' : '80%', boxSizing: 'border-box', display: visible || menu ? 'flex' : 'none', padding: '4px', gap: '4px', borderRadius: '8px', background: 'rgba(20,20,20,0.85)', backdropFilter: 'blur(12px)' }}>
    {actions.slice(0, count)}
    {overflow.length > 0 && <CreationCardActionButton integrated tooltip="更多" icon={<span aria-hidden="true">•••</span>} onClick={(event) => {
      const rect = event.currentTarget.getBoundingClientRect();
      setMenu(menu ? null : { left: Math.max(8, Math.min(rect.right - 178, window.innerWidth - 186)), top: rect.bottom + 8 });
    }} />}
    {menu && createPortal(<div onClick={(event) => event.stopPropagation()} style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 1200 }}>
      <DropdownMenu width="178px" onClose={() => setMenu(null)} style={{ position: 'fixed', bottom: 'auto', right: 'auto', marginBottom: 0, pointerEvents: 'auto', left: menu.left, top: Math.min(menu.top, Math.max(8, window.innerHeight - Math.min(overflow.length * 34 + 10, 360) - 8)), maxHeight: 'min(360px, calc(100vh - 16px))', overflowY: 'auto' }} items={overflow.map(({ props }) => ({ label: props.tooltip, icon: props.icon, disabled: props.disabled, onClick: props.onClick }))} />
    </div>, document.body)}
  </div>;
}
