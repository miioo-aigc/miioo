import { lazy, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import { WorkflowHeadbar } from './WorkflowHeadbar';
import '@xyflow/react/dist/style.css';
import { authFetch, getAuthSessionGeneration } from '../../api/request';
import { claimExample, exampleCards } from './HomeExamples';
import { Button } from '../ui';
import ProjectList from '../../pages/ProjectList';
import './GuestExample.css';
import { finishExampleNotice } from './ExampleNotice';

const base = (import.meta.env.VITE_API_BASE_URL || '') + '/api/v1/home-examples';

const CanvasView = lazy(() => import('../../pages/CanvasPage'));
const StoryView = lazy(() => import('../../pages/StoryboardPage'));

import HomeNavigationRail from './HomeNavigationRail';
import { SubjectWorkspace, SubjectEmptyIcons } from '../subject';
const ScriptOutline = lazy(() => import('../script/ScriptOutlineWorkspace'));
const GlobalSettings = lazy(() => import('../../pages/GlobalSettings'));
const Editor = lazy(() => import('../../pages/CompositionEditorPage'));
const unlocked = new Set(['global', 'script', 'subject', 'storyboard', 'edit']);
const noop = () => {};

function GuestSubjects({ tab, setTab, groups, edit, project }) {
  const subjectListRef = useRef(null);
  const sentinelRef = useRef(null);
  const [selected, select] = useState(null);
  const [items, update] = groups[tab] || groups.char;
  const subject = items.find(item => item.id === selected);
  return <SubjectWorkspace projectName={project.projectName} activeTab={tab} subjectListRef={subjectListRef}
    counts={{ char: project.chars.length, scene: project.scenes.length, prop: project.props.length }}
    onBack={project.onBack} onAddSubject={edit} onBatchGenerate={edit} onStartStoryboard={edit} onEnterSeedanceCertification={edit}
    onTabChange={key => { select(null); setTab(key); }} gridProps={{ ...project, activeTab: tab, sentinelRef,
      emptyIcons: SubjectEmptyIcons, charVoices: {}, charVoiceNames: {}, voiceList: [], batchLoadingSubjects: {},
      certificationGroups: [], certificationBySubject: {}, onSelect: (_, item) => select(item.id),
      onAdd: edit, onVoiceClick: edit, onVoiceRemove: edit, onDeleteSubject: edit, onDownloadImage: edit }}>
      {subject && <aside className="absolute right-0 top-0 bottom-0 z-20 bg-surface-base p-[16px] w-[340px] max-w-[42%] overflow-auto flex flex-col gap-[12px]">
        <div className="flex justify-between items-center">{subject.name}<Button onClick={() => select(null)}>关闭</Button></div>
        {subject.imageUrl && <img className="max-h-[40vh] object-contain" src={subject.imageUrl} alt={subject.name} />}
        <textarea className="min-h-[160px] p-[12px] rounded-[8px] bg-white-5" aria-label="提示词" value={subject.prompt ?? subject.description ?? ''}
          onChange={event => { const prompt = event.target.value; update(prev => prev.map(item => item.id === selected ? { ...item, prompt } : item)); }} />
        <Button onClick={edit}>生成</Button>
      </aside>}
  </SubjectWorkspace>;
}

function Project({ example, edit, close, navItems, bottomItems, onNavigate, onBottomChange }) {
  const [step, setStep] = useState('global');
  const [tab, setTab] = useState('char');
  const [episode, setEpisode] = useState(0);
  const outlineContainer = useRef(null);
  const [canvasId, select] = useState(example.data.defaultCanvasId || example.data.canvases?.[0]?.id);
  const initial = useMemo(() => {
    const media = new Map((example.media || []).map(m => [m.id, m]));
    const subjects = (example.data.subjects || []).map(s => ({ ...s, image_url: media.get(s.imageId)?.url,
      primary_image_url: media.get(s.imageId)?.url, desc: s.description, image: media.get(s.imageId)?.url, imageUrl: media.get(s.imageId)?.url, type: s.kind === 'character' ? 'char' : s.kind }));
    return { projectName: example.title, projectRatio: example.data.aspectRatio || '16:9',
      chars: subjects.filter(s => s.type === 'char'), scenes: subjects.filter(s => s.type === 'scene'),
      props: subjects.filter(s => s.type === 'prop'), episodes: (example.data.episodes || []).map((e, i) => ({
        ...e, name: e.title, episode_number: i + 1, content: e.text })) };
  }, [example]);
  const [chars, setChars] = useState(initial.chars);
  const [scenes, setScenes] = useState(initial.scenes);
  const [props, setProps] = useState(initial.props);
  const episodes = initial.episodes;
  const script = example.data.script || {};
  const structure = script.structure || script;
  const project = { ...initial, chars, scenes, props, episodes, onBack: close, onUnlockStep: noop };
  if (example.slot === 'canvas') return <CanvasView key={canvasId} example={example} edit={edit} canvasId={canvasId}
    onSelectCanvas={select} onBackHome={close} onBackProjects={close} onGoToAssets={edit} />;
  const change = next => { if (unlocked.has(next)) startTransition(() => setStep(next)); };
  const openEpisode = (index = 0) => { setEpisode(index); change('storyboard'); };
  return <>
    <WorkflowHeadbar activeStep={step} onStepChange={change} unlockedSteps={unlocked} isLoggedIn={false}
      currentUser={{}} onLoginClick={edit} onLogoClick={() => onNavigate('home')} onGoToAssets={() => onNavigate('assets')} />
    <div className="flex flex-1 min-h-0 overflow-hidden self-stretch">
    <HomeNavigationRail items={navItems} bottomItems={bottomItems} activeKey="project" onBottomChange={onBottomChange}
      onChange={key => key === 'project' ? change('global') : onNavigate(key)} />
    <div className="relative isolate flex flex-1 min-w-0 min-h-0 overflow-hidden self-stretch w-auto">
      {step === 'storyboard' ? <StoryView {...project} example={example} edit={edit} initialEpisodeIndex={episode} onStartEdit={() => change('edit')} onGenerateStoryboards={edit} />
        : step === 'edit' ? <Editor embedded example={example} onGuestLogin={edit} projectName={example.title}
          episodes={episodes} initialEpisode={episodes[episode]} onBack={() => change('storyboard')} />
        : step === 'subject' ? <GuestSubjects tab={tab} setTab={setTab} edit={edit} project={project}
          groups={{ char: [chars, setChars], scene: [scenes, setScenes], prop: [props, setProps] }} />
        : step === 'script' ? <div ref={outlineContainer} className="relative flex flex-col flex-1 min-w-0 overflow-auto px-[24px]">
          <ScriptOutline hideEpisodeActions loadingContainerRef={outlineContainer} projectSettings={{ aspectRatio: project.projectRatio }}
            data={{ ...structure, scriptDesign: structure.scriptDesign || { synopsis: script.synopsis || script.text },
              subjects: { characters: chars, scenes, props }, episodes: structure.episodes?.length ? structure.episodes : episodes }} />
        </div>
        : <GlobalSettings key={step} {...project} example={example} activeStep={step} onStepChange={change} scriptHasStarted scriptSubjectConfirmed isSubjectUnlocked
          onGoToSubject={next => { setTab(next || 'char'); change('subject'); }} onGoToStoryboard={openEpisode}
          onGoToEdit={index => { setEpisode(index); change('edit'); }} />}
    </div>
    </div>
  </>;
}

export default function GuestExample({ card, listSlot, onClose, onOpen, onLogin, ownerId, navItems, bottomItems, onNavigate, onBottomChange }) {
  const slot = listSlot || card.slot;
  const [snapshot, setSnapshot] = useState(null);
  const [error, setError] = useState('');
  const [retry, reload] = useState(0);
  const refreshed = useRef(0);
  const open = useRef(onOpen);
  open.current = onOpen;
  const claiming = !listSlot && ownerId != null;
  useEffect(() => {
    if (listSlot || slot !== 'canvas') return;
    if (error) finishExampleNotice();
    return () => queueMicrotask(() => { if (!mounted.current) finishExampleNotice(); });
  }, [error, listSlot, slot]);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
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
        if (snapshot) try { localStorage.setItem(`home-example:${ownerId}:${slot}:${snapshot.revision}`, id); } catch { /* 存储不可用 */ }
        open.current({ id, project_type: card.kind, name: snapshot?.title || card.name });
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
      startTransition(() => setSnapshot(result));
    }
    load().catch(() => { if (current() && (claiming || !snapshot)) setError(claiming ? '副本领取失败' : '示例暂不可用'); });
    return () => controller.abort();
  }, [slot, listSlot, claiming, ownerId, retry]);
  const status = error ? <div role="alert">{error} <Button onClick={() => reload(n => n + 1)}>重试</Button></div>
    : claiming ? '正在准备副本…' : !snapshot ? '加载中…' : null;
  if (listSlot) return <ProjectList
    title={slot === 'canvas' ? '画布项目' : '故事板项目'}
    projects={snapshot?.slot === slot ? [snapshot] : []}
    loading={!snapshot && !error} error={error} onRetry={() => reload(value => value + 1)}
    onNewProject={onLogin} onOpenProject={onOpen} />;
  const edit = () => { if (!claiming && snapshot) onLogin(); };
  const refresh = () => {
    if (Date.now() - refreshed.current < 30000) return;
    refreshed.current = Date.now();
    reload(n => n + 1);
  };
  const block = e => { e.preventDefault(); e.stopPropagation(); edit(); };
  if (!snapshot && !error && !claiming) return null;
  return <div className="guest-example-page" tabIndex={-1} autoFocus onErrorCapture={e => {
    if (['IMG', 'AUDIO', 'VIDEO'].includes(e.target.tagName)) refresh();
  }} onPasteCapture={e => { if (e.clipboardData?.files.length) block(e); }}
    onClickCapture={e => { if (e.target.closest?.('input[type=file]')) block(e); }}
    onDragOver={e => e.preventDefault()} onDropCapture={e => { if (e.dataTransfer?.files.length) block(e); }} onKeyDownCapture={e => {
      if (e.target.isContentEditable || e.target.closest?.('input, textarea')) return;
      if (e.target.closest?.('[data-example-editor]') && !((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's')) return;
      if (['Delete', 'Backspace'].includes(e.key) || ((e.ctrlKey || e.metaKey) && ['s', 'x', 'z', 'v'].includes(e.key.toLowerCase()))) {
        block(e);
      }
    }}>
    {status ? <div><Button onClick={onClose}>返回</Button>{status}</div>
      : <Project key={snapshot.revision} example={snapshot} edit={edit} close={onClose} navItems={navItems} bottomItems={bottomItems}
          onNavigate={onNavigate} onBottomChange={onBottomChange} />}
  </div>;
}
