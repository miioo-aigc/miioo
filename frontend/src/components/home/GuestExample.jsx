import { useEffect, useRef, useState } from 'react';
import { ReactFlow, Background, Controls } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { authFetch, getAuthSessionGeneration } from '../../api/request';
import { claimExample, exampleCards } from './HomeExamples';
import { Button } from '../ui';
import defaultCover from '../../assets/project-default-cover.png';
import './GuestExample.css';

const base = (import.meta.env.VITE_API_BASE_URL || '') + '/api/v1/home-examples';

function Media({ item, media, refresh }) {
  const ids = [item.assetId, item.imageId, item.videoId, item.audioId, item.content?.assetId, ...(item.mediaIds || [])];
  return [...new Set(ids.filter(Boolean))].map(id => {
    const file = media.get(id);
    if (!file?.url) return <span key={id}>暂无素材</span>;
    const props = { src: file.url, onError: refresh, className: 'nodrag nopan' };
    if (file.type === 'video') return <video key={id} {...props} controls preload="metadata" />;
    if (file.type === 'audio') return <audio key={id} {...props} controls preload="none" />;
    return <img key={id} {...props} draggable={false} alt={item.name || ''} />;
  });
}

function CanvasView({ data, edit, ...assets }) {
  const [id, select] = useState(data.defaultCanvasId);
  const canvas = data.canvases.find(c => c.id === id) || data.canvases[0];
  const { nodes = [], edges = [] } = canvas.document;
  const drag = useRef(null);
  return <>
    <nav>{data.canvases.map(c => <button key={c.id} aria-pressed={canvas.id === c.id} onClick={() => select(c.id)}>{c.title}</button>)}</nav>
    <div style={{ flex: 1, minHeight: 0 }}>
      <ReactFlow key={canvas.id} fitView colorMode="dark" nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} deleteKeyCode={null}
        onNodeDoubleClick={edit} nodes={nodes.map(n => {
          const item = n.data || n;
          return { id: n.id, position: n.position || { x: n.x || 0, y: n.y || 0 }, style: { width: n.width || 280 },
            data: { label: <div onPointerDown={e => { if (!e.target.closest('audio,video')) drag.current = [e.clientX, e.clientY]; }}
              onPointerMove={e => {
                if (drag.current && e.buttons === 1 && Math.hypot(e.clientX - drag.current[0], e.clientY - drag.current[1]) > 5) {
                  drag.current = null; edit();
                }
              }} onPointerUp={() => { drag.current = null; }}>
              <strong>{item.title || item.name}</strong><Media item={item} {...assets} />
              <div>{item.text || item.content?.text || item.prompt || (typeof item.content === 'string' ? item.content : '')}</div>
            </div> } };
        })} edges={edges.map(({ id, source, target }) => ({ id, source, target }))}>
        <Background /><Controls showInteractive={false} />
      </ReactFlow>
    </div>
  </>;
}

function StoryView({ data, edit, ...assets }) {
  const [tab, select] = useState('分镜');
  const items = (tab === '主体' ? data.subjects : data.shots) || [];
  return <>
    <nav>{['剧本', '主体', '分镜'].map(t => <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>{t}</button>)}</nav>
    <section key={tab} onDoubleClick={edit}>
      {tab === '剧本' ? <p>{typeof data.script === 'string' ? data.script : data.script?.text}</p> : items.map((item, index) =>
        <article key={item.id ?? index}><strong>{item.name || item.title || `${tab} ${item.order ?? index + 1}`}</strong>
          <p>{item.description || item.text || item.prompt}</p><Media item={item} {...assets} />
        </article>)}
    </section>
  </>;
}

export default function GuestExample({ card, listSlot, onClose, onOpen, onLogin, ownerId }) {
  const slot = listSlot || card.slot;
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [retry, reload] = useState(0);
  const refreshed = useRef(0);
  const open = useRef(onOpen);
  open.current = onOpen;
  const claiming = !listSlot && ownerId != null;
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const session = getAuthSessionGeneration();
    const current = () => !signal.aborted && (!claiming || session === getAuthSessionGeneration());
    setError('');
    async function request(path, options) {
      if (!current()) throw new Error('会话已切换');
      const send = claiming ? authFetch : fetch;
      const response = await send(base + path, { ...options, signal, cache: 'no-store', credentials: claiming ? 'include' : 'omit' });
      if (!response.ok) throw new Error(response.status === 404 ? '示例暂不可用' : '示例加载失败');
      return response.json();
    }
    async function load() {
      if (claiming) {
        const id = await claimExample(slot, request, () => new Promise(resolve => setTimeout(resolve, 1500)));
        if (!current()) return;
        try { localStorage.setItem(`home-example:${ownerId}:${slot}:${snapshot.revision}`, id); } catch { /* 存储不可用 */ }
        open.current({ id, project_type: card.kind, name: snapshot.title });
        return;
      }
      const result = await request(listSlot ? '' : `/${slot}/preview`);
      if (!current()) return;
      if (listSlot) {
        setSnapshot(exampleCards(result, null).find(item => item.slot === slot) || { unpublished: true });
        return;
      }
      if (result.slot !== slot || result.revision == null || !result.data || !Array.isArray(result.media ?? []) ||
        (slot === 'canvas' && !result.data.canvases?.[0]?.document)) throw new Error('示例内容不完整');
      setSnapshot(result);
    }
    load().catch(() => { if (current()) setError(claiming ? '副本领取失败' : '示例暂不可用'); });
    return () => controller.abort();
  }, [slot, listSlot, claiming, ownerId, retry]);
  const status = error ? <div role="alert">{error} <Button onClick={() => reload(n => n + 1)}>重试</Button></div>
    : claiming ? '正在准备副本…' : !snapshot ? '加载中…' : null;
  if (listSlot) return <div className="guest-project-list">
    <h2>{slot === 'canvas' ? '画布项目' : '故事板项目'}</h2>
    <Button onClick={onLogin}>新建项目</Button>
    {status || (snapshot.unpublished ? <p>暂无项目</p> : <button className="guest-example-card" onClick={() => onOpen(snapshot)}>
      <img src={snapshot.cover || defaultCover} alt="" /><strong>{snapshot.name}</strong><span>官方示例</span>
    </button>)}
  </div>;
  const View = slot === 'canvas' ? CanvasView : StoryView;
  const edit = () => { if (!claiming && snapshot) onLogin(); };
  const refresh = () => {
    if (Date.now() - refreshed.current < 30000) return;
    refreshed.current = Date.now();
    reload(n => n + 1);
  };
  return <div className="guest-example-page" tabIndex={-1} autoFocus onPaste={e => { e.preventDefault(); edit(); }}
    onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); edit(); }} onKeyDown={e => {
      if (['Delete', 'Backspace'].includes(e.key) || ((e.ctrlKey || e.metaKey) && ['s', 'x', 'z', 'v'].includes(e.key.toLowerCase()))) {
        e.preventDefault(); edit();
      }
    }}>
    <header><Button onClick={onClose}>返回</Button><strong>{snapshot?.title || card.name}</strong><span>只读</span>
      <Button onClick={edit} disabled={!snapshot || claiming}>编辑</Button></header>
    {status || <View key={snapshot.revision} data={snapshot.data} edit={edit} refresh={refresh} media={new Map((snapshot.media || []).map(m => [m.id, m]))} />}
  </div>;
}
