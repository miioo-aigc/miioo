import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Trash2, Upload, FolderOpen, X } from 'lucide-react';
import { useCompositionEditorStore as store, serializeTimeline } from '../../stores/compositionEditorStore';
import PreviewCanvas from '../compositionEditor/PreviewCanvas';
import TimelineBar from '../compositionEditor/TimelineBar';
import PropsPanel from '../compositionEditor/PropsPanel';
import ResizableWorkspace from '../compositionEditor/ResizableWorkspace';
import AssetPickerModal from '../AssetPickerModal';
import { uploadCanvasAsset } from '../../api/canvasAssets';
import { authFetch } from '../../api/request';
import { allocateSubtitles, DEFAULT_SUBTITLE_STYLE, parseSubtitleFile } from '../../utils/SubtitleImport';
import { appendCanvasNode, createCanvasNode } from './canvasNodeUtils';
import { applyCanvasAsset, toCanvasAsset } from './CanvasAssets';
import { prepareCanvasMediaAsset } from './CanvasMediaSize';
import { getCanvasReferenceNodePosition, removeCanvasReference } from './CanvasReferences';
import { clipSegment, clipSources, linkClip, timedSegments } from './ClipProject';

function hydrate(segment, sources) {
  const source = sources.find(s => s.sourceId === segment.sourceId);
  const asset = source?.asset;
  return { ...segment, name: segment.name || source?.name, sourceUrl: asset?.url, thumbnailUrl: asset?.thumbnail_url || (segment.type === 'image' ? asset?.url : null), posterUrl: asset?.poster_url };
}

function appendInput(nodes, target, asset, output = false) {
  let source = !output && nodes.find(n => n.type === asset.asset_type && asset.asset_id && n.data.asset?.asset_id === asset.asset_id);
  if (!source) {
    const position = getCanvasReferenceNodePosition(nodes, target);
    if (output) position.x = target.position.x + (target.measured?.width || 240) + 100;
    source = createCanvasNode(asset.asset_type, position);
    nodes = applyCanvasAsset(appendCanvasNode(nodes, source), source.id, asset);
  }
  return output ? nodes : linkClip(nodes, { source: source.id, target: target.id }, true);
}

function cuesFor(text) {
  if (text.includes('-->')) {
    const result = parseSubtitleFile(text, text.trim().startsWith('WEBVTT') ? 'vtt' : 'srt');
    return result.cues ?? result;
  }
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map((line,i) => ({ text: line, start: i*3, duration: 3 }));
}

export default function ClipWorkspace({ session, nodes, setNodes, canvasId, projectId, persist, close }) {
  const node = nodes.find(n => n.id === session.id);
  const project = node.data.clip;
  const sources = clipSources(nodes,node);
  const [picker,setPicker] = useState(false);
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState('');
  const [ready,setReady] = useState(false);
  const file = useRef();
  const last = useRef(null);
  const restoring = useRef(false);
  const initial = useRef({project,sources});
  useLayoutEffect(() => {
    const prev = store.getState();
    const {project: p, sources: items} = initial.current;
    store.setState({ ...store.getInitialState(), loaded:true, projectId:null, name:node.data.label,
      segments:p.segments.map(s => hydrate(s,items)), aspectRatio:p.aspectRatio || '16:9',
      trackSettings:p.trackSettings, resolution:p.resolution || '1080p', playing:session.preview,
      mainTracks:p.mainTracks || { V:null,A:null,S:null } },true);
    const unsubscribe = store.subscribe((state,old) => {
      if (restoring.current) return;
      if (session.preview || state.transformInProgress || (state.dirtyRev === old.dirtyRev && state.trackSettings === old.trackSettings && state.segments === old.segments && state.aspectRatio === old.aspectRatio && state.resolution === old.resolution)) return;
      const segments = state.segments.map(s => {
        const clean = {...s};
        for (const field of ['sourceUrl','posterUrl','thumbnailUrl']) delete clean[field];
        return clean;
      });
      last.current = segments;
      setNodes(current => current.map(n => n.id !== session.id ? n : { ...n,data:{...n.data,clip:{...n.data.clip,segments,
        aspectRatio:state.aspectRatio,resolution:state.resolution,mainTracks:state.mainTracks,trackSettings:state.trackSettings}} }), {record:false});
    });
    setReady(true);
    return () => { unsubscribe(); store.setState(prev,true); };
  },[session,setNodes,node.data.label]);

  useLayoutEffect(() => {
    if (project.segments === last.current || project === initial.current.project) return;
    const state = store.getState();
    restoring.current = true;
    try {
      store.setState({ segments:project.segments.map(s => hydrate(s,sources)), aspectRatio:project.aspectRatio || state.aspectRatio, past:[],future:[],selectedId:null,selectedIds:[] });
    } finally { restoring.current = false; }
  },[project]);

  async function run(action) {
    setBusy(true); setMessage('');
    try { await action(); } catch(err) { setMessage(err.message || '操作失败，请重试'); } finally { setBusy(false); }
  }
  async function add(items) {
    const assets = [];
    for (const item of items) {
      const value = item instanceof File ? await uploadCanvasAsset(item,item.type.split('/')[0],{projectId,canvasId}) : item;
      const asset = toCanvasAsset(value,'video');
      if (!asset?.asset_id) throw new Error('素材尚未上传完成');
      assets.push(await prepareCanvasMediaAsset(asset));
    }
    setNodes(current => assets.reduce((all,a) => appendInput(all,node,a),current));
    setPicker(false);
  }
  function place(source) {
    if (!source?.key) return;
    try {
      const state = store.getState();
      const added = source.type === 'subtitle' ? allocateSubtitles(state.segments,cuesFor(source.key),state.mainTracks.S || 'S1').map(c => ({ ...c,id:crypto.randomUUID(),sourceId:source.sourceId,type:'subtitle',name:c.text,offset:0,style:{...DEFAULT_SUBTITLE_STYLE,...c.style} })) : [hydrate(clipSegment(source,state),sources)];
      store.setState({ segments:timedSegments([...state.segments,...added]),dirty:true,dirtyRev:state.dirtyRev+1,playing:false });
    } catch { setMessage('字幕时间码有误，请检查文本'); }
  }
  async function save(action) {
    if (!await persist()) throw new Error('画布尚未保存，请等待上传或生成完成后重试');
    if (action === 'exit') return close();
    if (action !== 'export') return setMessage('已保存');
    const state = store.getState();
    const response = await authFetch(`${import.meta.env.VITE_API_BASE_URL || ''}/api/canvases/${encodeURIComponent(canvasId)}/nodes/${encodeURIComponent(node.id)}/exports`,{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({ requestId:crypto.randomUUID(),timeline:serializeTimeline(state.segments),aspectRatio:state.aspectRatio,resolution:state.resolution,trackSettings:state.trackSettings,mainTracks:state.mainTracks })
    });
    if (!response.ok) throw new Error('导出失败，请稍后重试');
    const asset = toCanvasAsset((await response.json()).asset,'video');
    if (!asset?.asset_id || asset.asset_type !== 'video') throw new Error('导出未返回视频资产');
    setNodes(current => appendInput(current,node,asset,true));
    if (!await persist()) throw new Error('已生成成片，请重新保存画布');
    setMessage('成片已添加到画布');
  }
  const host = session.preview && document.getElementById(`clip-preview-${session.id}`);
  if (host) return createPortal(<div className="relative size-full overflow-hidden bg-black" onPointerDown={e=>e.stopPropagation()}>
    {ready && <PreviewCanvas/>}
    <button aria-label="关闭预览" className="absolute right-1 top-1 z-20 rounded bg-black/70 p-1 text-white" onClick={close}><X size={16}/></button>
  </div>,host);
  const assets = <section className="flex h-full flex-col gap-3 overflow-auto bg-surface-card p-3 text-sm">
    <div className="flex items-center gap-3"><strong className="mr-auto">素材箱</strong>
      <input hidden ref={file} type="file" multiple accept="image/*,video/*,audio/*" onChange={e => { const files = Array.from(e.target.files); e.target.value=''; run(() => add(files)); }}/>
      <button title="本地上传" onClick={() => file.current.click()}><Upload size={16}/></button><button title="资产库" onClick={() => setPicker(true)}><FolderOpen size={16}/></button></div>
    {sources.map(s => <div key={s.sourceId} draggable={Boolean(s.key)} onDragStart={e => e.dataTransfer.setData('application/x-clip-source',s.sourceId)} className="flex items-center gap-2 border-b border-white-10 py-2">
      <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}{!s.key && '（未就绪）'}</span>
      <button title="添加到轨道" disabled={!s.key} onClick={() => place(s)}><Plus size={16}/></button>
      <button title="移除并断开连线" onClick={() => setNodes(current => removeCanvasReference(current,node.id,s.sourceId))}><Trash2 size={15}/></button>
    </div>)}
  </section>;
  return <section role="dialog" aria-label="剪辑模式" className="fixed inset-0 z-[100] flex flex-col bg-surface-base text-text-primary" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
    <header className="flex h-14 shrink-0 items-center gap-5 border-b border-white-10 px-5 text-sm"><strong className="mr-auto">{node.data.label}</strong><span role="status">{busy ? '处理中…' : message}</span>
      {!session.preview && <><button disabled={busy} onClick={() => run(() => save('save'))}>保存</button><button disabled={busy || !project.segments.length} onClick={() => run(() => save('export'))}>导出成片</button></>}
      <button disabled={busy} className="flex items-center gap-1" onClick={() => session.preview ? close() : run(() => save('exit'))}><X size={16}/>退出</button>
    </header>
    <div inert={busy} className="min-h-0 flex-1">{ready && (session.preview ? <PreviewCanvas/> : <ResizableWorkspace assets={assets} preview={<PreviewCanvas/>} properties={<PropsPanel canvasClip/>} timeline={<div className="h-full" onDrop={e => place(sources.find(s => s.sourceId === e.dataTransfer.getData('application/x-clip-source')))}><TimelineBar showToast={setMessage}/></div>}/>)}</div>
    {picker && <AssetPickerModal open isOpen projectId={projectId} onClose={() => setPicker(false)} onConfirm={items => run(() => add(items))}/>}
  </section>;
}
