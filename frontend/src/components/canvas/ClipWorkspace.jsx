import { useLayoutEffect, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import CanvasProjectHeader from './CanvasProjectHeader';
import Button from '../ui/Button';
import DropdownMenu from '../ui/DropdownMenu';
import { ChevronDown } from 'lucide-react';
import AssetLibraryPanel from '../compositionEditor/AssetLibraryPanel';
import { computeTotalDuration, useCompositionEditorStore as store } from '../../stores/compositionEditorStore';
import { ExportDialog } from '../compositionEditor/ExportModal';
import { attachClipDownload, clipDownloadKey, clipDownloadLabel, runClipDownload } from './ClipDownload';
import PreviewCanvas from '../compositionEditor/PreviewCanvas';
import TimelineBar from '../compositionEditor/TimelineBar';
import PropsPanel from '../compositionEditor/PropsPanel';
import ResizableWorkspace from '../compositionEditor/ResizableWorkspace';
import { uploadCanvasAsset } from '../../api/canvasAssets';
import { allocateSubtitles, DEFAULT_SUBTITLE_STYLE, parseSubtitleFile } from '../../utils/SubtitleImport';
import { appendCanvasNode, createCanvasNode } from './canvasNodeUtils';
import { applyCanvasAsset, toCanvasAsset } from './CanvasAssets';
import { prepareCanvasMediaAsset } from './CanvasMediaSize';
import { getCanvasReferenceNodePosition, removeCanvasReference } from './CanvasReferences';
import { clipSegment, clipSources, linkClip, timedSegments, restoreClipLengths } from './ClipProject';

function hydrate(segment, sources) {
  const source = sources.find(s => s.sourceId === segment.sourceId);
  const asset = source?.asset;
  if (segment.type === 'subtitle') return { ...segment, name:segment.text, style:{...DEFAULT_SUBTITLE_STYLE,...segment.style} };
  return { ...segment, assetId:source?.key, sourceAspectRatio:source?.ratio,
    sourceDuration:segment.type === 'image' ? null : source?.duration, name: segment.name || source?.name,
    sourceUrl: asset?.url, thumbnailUrl: asset?.thumbnail_url || (segment.type === 'image' ? asset?.url : null), posterUrl: asset?.poster_url };
}

function appendInput(nodes, target, asset) {
  let source = nodes.find(n => n.type === asset.asset_type && asset.asset_id && n.data.asset?.asset_id === asset.asset_id);
  if (!source) {
    const position = getCanvasReferenceNodePosition(nodes, target);
    source = createCanvasNode(asset.asset_type, position);
    nodes = applyCanvasAsset(appendCanvasNode(nodes, source), source.id, asset);
  }
  return linkClip(nodes, { source: source.id, target: target.id }, true);
}

function cuesFor(text) {
  if (text.includes('-->')) {
    const result = parseSubtitleFile(text, text.trim().startsWith('WEBVTT') ? 'vtt' : 'srt');
    return result.cues ?? result;
  }
  return text.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map((line,i) => ({ text: line, start: i*3, duration: 3 }));
}

export default function ClipWorkspace({ session, nodes, setNodes, retryDuration, canvasId, projectId, refreshVideoSource, persist, exportClip, close, onBackHome, projectName, canvasName, saveStatus, notify }) {
  const node = nodes.find(n => n.id === session.id);
  const project = node.data.clip;
  const sources = clipSources(nodes,node);
  const [exportOpen,setExportOpen] = useState(false);
  const [busy,setBusy] = useState(false);
  const [download,setDownload] = useState(null);
  const [jianying, setJianying] = useState(null);
  const packing = jianying?.status === 'exporting' || jianying?.downloading;
  const [dialogOpen,setDialogOpen] = useState(false);
  const wasDownloading = useRef(false);
  const downloading = download?.status === 'exporting' || download?.downloading;
  useLayoutEffect(() => {
    if (wasDownloading.current && !downloading && !dialogOpen && download) {
      const error = download.error || download.downloadError;
      notify(error || '已启动下载，请在浏览器下载列表中查看', error ? 'error' : 'success');
    }
    wasDownloading.current = downloading;
  }, [download, downloading, dialogOpen, notify]);
  const downloadKey = clipDownloadKey(canvasId, node.id);
  const packageKey = clipDownloadKey(canvasId, node.id, 'jypack');
  useLayoutEffect(() => attachClipDownload(downloadKey, setDownload), [downloadKey]);
  useLayoutEffect(() => attachClipDownload(packageKey, setJianying), [packageKey]);
  function downloadClip(previous) {
    setDialogOpen(true);
    void runClipDownload({ canvasId, nodeId:node.id, name:node.data.label, total:computeTotalDuration(project.segments) },
      () => exportClip(node.id, project, 'download'), setDownload, previous);
  }
  function chooseExport(destination) {
    setExportOpen(false);
    if (destination === 'download') return downloadClip();
    if (destination === 'jypack') {
      void runClipDownload({ canvasId, nodeId: node.id, format: 'jypack' },
        () => exportClip(node.id, project, destination), setJianying);
      return;
    }
    run(() => exportClip(node.id, project, destination));
  }
  const ready = store(state => state.loaded && state.projectId === projectId && state.compositionId === null);
  const last = useRef(null);
  const restoring = useRef(false);
  const initial = useRef({project,sources});
  useLayoutEffect(() => {
    const prev = store.getState();
    const {project: p, sources: items} = initial.current;
    store.setState({ ...store.getInitialState(), loaded:true, projectId, name:node.data.label,
      segments:p.segments.map(s => hydrate(s,items)), aspectRatio:p.aspectRatio || '16:9',
      trackSettings:p.trackSettings || store.getInitialState().trackSettings, resolution:p.resolution || '1080p', playing:false,
      mainTracks:p.mainTracks || { V:null,A:null,S:null } },true);
    const unsubscribe = store.subscribe((state,old) => {
      if (restoring.current) return;
      if (state.transformInProgress || (state.dirtyRev === old.dirtyRev && state.mainTracks === old.mainTracks && state.trackSettings === old.trackSettings && state.segments === old.segments && state.aspectRatio === old.aspectRatio && state.resolution === old.resolution)) return;
      const segments = state.segments.map(s => {
        const clean = {...s};
        for (const field of ['sourceUrl','posterUrl','thumbnailUrl']) delete clean[field];
        return clean;
      });
      last.current = segments;
      setNodes(current => current.map(n => n.id !== session.id ? n : { ...n,data:{...n.data,clip:{...n.data.clip,segments,
        aspectRatio:state.aspectRatio,resolution:state.resolution,mainTracks:state.mainTracks,trackSettings:state.trackSettings}} }), {record:false});
    });
    return () => { unsubscribe(); store.setState(prev,true); };
  },[session,setNodes,node.data.label,projectId]);

  useLayoutEffect(() => {
    if (project.segments === last.current || project === initial.current.project) return;
    restoring.current = true;
    try {
      store.setState({ segments:project.segments.map(s => hydrate(s,sources)), aspectRatio:project.aspectRatio || '16:9', past:[],future:[],selectedId:null,selectedIds:[] });
    } finally { restoring.current = false; }
  },[project]);

  async function run(action) {
    if (busy) return;
    setBusy(true);
    try { await action(); } catch(err) { notify(err.message || '操作失败，请重试', 'warning'); } finally { setBusy(false); }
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
  }
  function place(source) {
    if (!source?.key) return;
    if (source.type !== 'subtitle' && !source.duration) {
      const status = retryDuration(source.sourceId);
      if (status === 'missing') return notify('素材地址不可用，请刷新画布后重试','warning');
      return notify(status === 'retry' ? '上次读取时长失败，正在重试，时长显示后请再次添加' : '正在读取素材时长，时长显示后请再次添加','info');
    }
    try {
      const state = store.getState();
      const added = source.type === 'subtitle' ? allocateSubtitles(state.segments,cuesFor(source.text),state.mainTracks.S || 'S1').map(c => ({ ...c,id:crypto.randomUUID(),sourceId:source.sourceId,type:'subtitle',name:c.text,offset:0,style:{...DEFAULT_SUBTITLE_STYLE,...c.style} })) : [hydrate(clipSegment(source,state),sources)];
      store.setState({ segments:timedSegments([...state.segments,...added]),dirty:true,dirtyRev:state.dirtyRev+1,playing:false });
    } catch { notify('字幕时间码有误，请检查文本', 'warning'); }
  }
  function restoreLengths() {
    const state = store.getState();
    const {changed,segments} = restoreClipLengths(state.segments,sources,state.trackSettings);
    if (!changed.length) return notify('没有可恢复的片段');
    const detail = changed.map(s=>`${s.name || s.track}：3 秒 → ${s.duration} 秒`).join('\n');
    if (!window.confirm(`恢复以下片段的原始时长？手动裁成 3 秒的片段也会被修改，同轨后续片段将相应移动。\n${detail}`)) return;
    store.setState({segments,playing:false,dirty:true,dirtyRev:state.dirtyRev+1});
    notify(`已恢复 ${changed.length} 个片段的原始时长`);
  }
  async function save(action) {
    if (action === 'exit') notify('正在保存当前工程');
    if (!await persist(action)) throw new Error('画布尚未保存，请等待上传或生成完成后重试');
    if (action === 'exit') return close();
    notify('已保存');
  }
  const exit = () => run(() => save('exit'));
  const manualSave = () => saveStatus !== 'saving' && run(() => save('save'));
  const remove = s => setNodes(current => removeCanvasReference(current,node.id,s.sourceId));
  const drag = s => ({ draggable:Boolean(s.key), onDragStart:e => e.dataTransfer.setData('application/x-clip-source',s.sourceId) });
  const subtitles = sources.filter(s => s.type === 'subtitle').map(s => <div key={s.sourceId} {...drag(s)} className="flex items-center gap-2 border-b border-white-10 py-2 text-sm">
      <span className="min-w-0 flex-1 truncate" title={s.name}>{s.name}{!s.key && '（未就绪）'}</span>
      <button title="添加到轨道" disabled={!s.key} onClick={() => place(s)}><Plus size={16}/></button>
      <button title="移除并断开连线" onClick={() => remove(s)}><Trash2 size={15}/></button>
    </div>);
  const assets = <AssetLibraryPanel projectId={projectId} canvas={{ place, drag, subtitles, add:items => run(() => add(items)) }}
    onRemoveAsset={asset => remove(asset.source)} albumState={{ assets:sources.filter(s => s.type !== 'subtitle').map(s => ({
      ...s.asset, duration:s.duration, source:s, id:s.key, asset_type:s.type, fileUrl:s.asset?.url, name:s.key ? s.name : `${s.name}（未就绪）`,
    })) }} />;
  return <section data-clip-workspace aria-busy={busy} aria-label="剪辑模式" className="fixed inset-0 z-[100] flex flex-col bg-surface-base text-text-primary" onDragOver={e => e.preventDefault()} onDrop={e => e.preventDefault()}>
    <header className="relative h-[60px] shrink-0">
      <CanvasProjectHeader projectName={projectName} canvasName={canvasName} saveStatus={saveStatus} onBackProjects={exit}
        onBackHome={() => run(onBackHome)}
        clip={{ name:node.data.label, busy, save:manualSave, actions:<>
          {project.segments.some(s=>['audio','video'].includes(s.type) && s.duration===3 && !s.offset && (s.speed??1)===1 && !project.trackSettings?.[s.track]?.locked && sources.some(src=>src.sourceId===s.sourceId && src.duration && src.duration!==3)) &&
            <Button variant="secondary" disabled={busy} onClick={()=>run(restoreLengths)}>恢复原始时长</Button>}
          <Button variant="secondary" disabled={busy} onClick={exit}>退出</Button>
          <div className="relative" onKeyDown={e => { if (e.key === 'Escape') setExportOpen(false); }}>
            <Button variant="accent" disabled={!downloading && (busy || !project.segments.length)} aria-expanded={exportOpen}
              data-clip-export="trigger" onClick={() => downloading ? setDialogOpen(true) : setExportOpen(open => !open)}>{downloading ? '成片导出中' : '导出成片'}<ChevronDown size={16}/></Button>
            {exportOpen && <DropdownMenu triggerSelector="[data-clip-export]" onClose={() => setExportOpen(false)}
              style={{top:'100%',right:0,left:'auto',bottom:'auto',marginTop:6}} width="max-content" items={[
                {key:'canvas',label:'导出到画布',onClick:() => chooseExport('canvas')},
                {key:'download',label:clipDownloadLabel(download, 'mp4'),onClick:() => chooseExport('download')},
                {key:'jianying',label:clipDownloadLabel(jianying, 'jypack'),disabled:Boolean(packing),onClick:() => chooseExport('jypack')},
              ]}/>}
          </div>
        </> }} />
    </header>
    {dialogOpen && download && <ExportDialog exportState={download} name={download.name} total={download.total}
      closeExport={() => setDialogOpen(false)} retryExport={() => downloadClip(download)} downloadExport={() => downloadClip(download)} />}
    <div inert={busy || dialogOpen} className="min-h-0 flex-1 flex flex-col">
      {ready && <ResizableWorkspace assets={assets} preview={<PreviewCanvas refreshVideoSource={refreshVideoSource}/>} properties={<PropsPanel canvasClip/>}
        timeline={
          <div className="flex size-full min-w-0 min-h-0 flex-1" onDrop={e => place(sources.find(s => s.sourceId === e.dataTransfer.getData('application/x-clip-source')))}>
            <TimelineBar canvasId={canvasId} showToast={notify} onSave={manualSave}/>
          </div>
        }
      />}
    </div>
  </section>;
}
