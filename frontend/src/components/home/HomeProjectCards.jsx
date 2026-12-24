import { useEffect, useRef, useState } from 'react';
import { authFetch, getAuthSessionGeneration } from '../../api/request';
import { claimExample, exampleCards } from './HomeExamples';
import { showGlobalToast } from '../../stores/toastStore';
import { startExampleNotice, finishExampleNotice } from './ExampleNotice';
import { Button } from '../ui';
import useHomeCardTilt from './useHomeCardTilt';
import HomeLightWash from './HomeLightWash';

function registerReflection(canvas) {
  if (canvas) document.dispatchEvent(new Event('home-reflection-ready'));
}
import { selectHomeCards, projectEditedTime } from './HomeRecentProjects';
import canvasIcon from '../../assets/home/new-canvas.svg';
import storyboardIcon from '../../assets/home/new-storyboard.svg';
import defaultCover from '../../assets/project-default-cover.png';
import { normalizeImageUrl } from '../../utils/imageUrl';
/** Four slots: separate creation entries + two recents, or stacked entries + three recents. */
const endpoint = (import.meta.env.VITE_API_BASE_URL || '') + '/api/v1/home-examples';
function storage() {
  try { return window.localStorage; } catch { return null; }
}

export default function HomeProjectCards({ projects = [], loading, error, onRetry, onCreateCanvas, onCreateStoryboard, onOpenProject, ownerId, onLogin }) {
  const [officialExamples, setExamples] = useState();
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(null);
  const [claimError, setClaimError] = useState(null);
  const task = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setExamples(undefined);
    setFailed(false);
    setBusy(null);
    setClaimError(null);
    fetch(endpoint, { cache: 'no-store', signal }).then(async response => {
      if (!response.ok) throw new Error('读取示例失败');
      const cards = exampleCards(await response.json(), ownerId, storage());
      if (!signal.aborted) setExamples(cards);
    }).catch(() => { if (!signal.aborted) setFailed(true); });
    return () => {
      controller.abort();
      if (task.current) finishExampleNotice();
      task.current?.abort();
      task.current = null;
    };
  }, [ownerId, retry]);

  async function openExample(card) {
    if (task.current) return;
    if (card.slot === 'canvas' && !startExampleNotice()) return;
    if (ownerId == null) { onOpenProject(card); return; }
    const controller = new AbortController();
    task.current = controller;
    const { signal } = controller;
    const session = getAuthSessionGeneration();
    const current = () => !signal.aborted && getAuthSessionGeneration() === session;
    setBusy(card.id);
    setClaimError(null);
    try {
      const id = await claimExample(card.slot, async (path, options) => {
        if (!current()) throw new Error('会话已切换');
        const response = await authFetch(endpoint + path, { ...options, signal, cache: 'no-store' });
        if (!response.ok) throw new Error('领取失败');
        return response.json();
      }, () => new Promise(resolve => setTimeout(resolve, 1500)));
      if (!current()) return;
      try { storage()?.setItem(card.key, id); } catch { /* 仍可打开副本 */ }
      await onOpenProject({ id, name: card.name, project_type: card.kind });
    } catch {
      if (current()) {
        setClaimError(card.id);
        if (card.slot === 'canvas') showGlobalToast('打开官方示例失败，请重试', 'error');
      }
    } finally {
      if (task.current === controller) {
        if (card.slot === 'canvas') finishExampleNotice();
        task.current = null;
        setBusy(null);
      }
    }
  }
  const { compact, cards } = selectHomeCards(projects, officialExamples);
  const layoutKey = [compact, loading, error, ...cards.map(card => card.id)].join(':');
  const ref = useHomeCardTilt(true, layoutKey);
  const create = kind => <Button key={kind} variant="secondary" className="home-comparison__card home-comparison__create" onClick={kind === 'canvas' ? onCreateCanvas : onCreateStoryboard} contentClassName="home-comparison__card-content" style={{ outline: 'none' }}>
    <canvas ref={registerReflection} data-home-reflection={kind} width={48} height={12} aria-hidden="true" />
    <img className="home-comparison__card-icon" src={kind === 'canvas' ? canvasIcon : storyboardIcon} alt="" />
    <span className="home-comparison__card-copy"><span className="home-comparison__card-title">{kind === 'canvas' ? '新建画布' : '新建故事板'}</span><span className="home-comparison__card-description">{kind === 'canvas' ? '自由节点，无限空间' : '智能漫剧工作流水线'}</span></span>
  </Button>;
  return <div ref={ref} className="home-comparison__cards" data-card-tilt>
    <HomeLightWash />
    {compact ? <div className="home-comparison__stack">{create('canvas')}{create('storyboard')}</div> : <>{create('canvas')}{create('storyboard')}</>}
    {loading || error ? <div className="home-comparison__card home-comparison__project-state" role="status">{loading ? '加载最近项目…' : <><span>{error}</span><Button onClick={onRetry}>重试</Button></>}</div> : cards.map(card => {
      const label = failed ? '示例加载失败，点击重试' : !officialExamples ? '加载示例…' : !card.slot ? '官方示例 · 敬请期待' : busy === card.id ? '正在准备副本…' : claimError === card.id ? '打开失败，点击重试' : '官方示例';
      const edited = projectEditedTime(card);
      const cover = normalizeImageUrl(card.cover) || defaultCover;
      // 保留指针事件，让加载中和未发布的示例也能跟随鼠标倾斜。
      const unavailable = card.official && (!!busy || (!card.slot && !failed));
      return <button key={card.id} type="button" className="home-comparison__card home-comparison__example" aria-disabled={unavailable} tabIndex={unavailable ? -1 : undefined} onClick={() => {
        if (unavailable) return;
        if (!card.official) return onOpenProject?.(card);
        if (failed) return setRetry(value => value + 1);
        void openExample(card);
      }}>
        <img className="home-comparison__cover" src={cover} alt="" onError={({ currentTarget }) => {
          if (currentTarget.getAttribute('src') !== defaultCover) currentTarget.src = defaultCover;
        }} />
        <span className="home-comparison__card-copy"><span className="home-comparison__card-title">{card.name}</span><span className="home-comparison__card-description">{card.official ? label : (edited ? <time dateTime={edited.replace(' ', 'T') + '+08:00'}>{edited.slice(0, 16)}</time> : '最近编辑时间未知')}</span></span>
      </button>;
    })}
  </div>;
}
