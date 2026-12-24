import { Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import moreIcon from '../../assets/creation-session-more.svg';
import { Button, DropdownMenu } from '../ui';

export default function CreationSessionListItem({ session, selected, onSelect, onRename, onDelete }) {
  const [menu, setMenu] = useState(null);
  const [hovered, setHovered] = useState(false);
  return <div className="group/session relative flex items-center rounded-[8px]"
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    style={{ backgroundColor: selected ? '#FFFFFF0F' : hovered ? '#FFFFFF08' : 'transparent', transition: 'background-color 0.12s' }}>
    <Button variant="secondary" onClick={onSelect} aria-current={selected ? 'page' : undefined}
      title={session.title} contentClassName={"min-w-0 w-full justify-start !text-font-size-14 " + (selected ? '!text-white font-font-weight-medium' : '!text-white/70 group-hover:!text-white/70 group-active:!text-white/70')}
      className="!border-0 !bg-transparent !pl-[12px] !pr-[36px] hover:!bg-transparent active:!bg-transparent"
      style={{ height: '38px', width: '100%', justifyContent: 'flex-start', boxShadow: 'none', outline: 'none' }}>
      <span className="truncate">{session.title}</span>
    </Button>
    <Button variant="link" aria-label={'更多操作：' + session.title} aria-haspopup="menu" aria-expanded={Boolean(menu)}
      className={'absolute right-[4px] !text-text-secondary group-hover/session:opacity-100 focus-visible:opacity-100 ' + (menu ? 'opacity-100' : 'opacity-0')}
      style={{ width: '24px', height: '24px', right: '12px', borderRadius: '6px', backgroundColor: menu ? 'rgba(255,255,255,0.15)' : '#00000080' }} onClick={(event) => { const rect = event.currentTarget.getBoundingClientRect(); setMenu(menu ? null : { left: rect.left, top: rect.bottom + 4 }); }}><img src={moreIcon} alt="" aria-hidden="true" width={16} height={16} /></Button>
    {menu && <DropdownMenu width="max-content" className="whitespace-nowrap" style={{ position: 'fixed', bottom: 'auto', right: 'auto', left: Math.min(menu.left, window.innerWidth - 186), top: Math.min(menu.top, window.innerHeight - 90), zIndex: 120 }}
      onClose={() => setMenu(null)} items={[
        { key: 'rename', label: '重命名', icon: <Pencil size={16} />, onClick: () => onRename?.(session), disabled: !onRename },
        { key: 'delete', label: '删除会话', icon: <Trash2 size={16} />, color: '#FFFFFF', dangerOnHover: true, onClick: () => onDelete?.(session), disabled: !onDelete },
      ]} />}
  </div>;
}
