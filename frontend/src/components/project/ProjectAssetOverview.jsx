import { useProjectOverviewPages } from "../../hooks/useProjectOverviewPages";
/** 分镜按当前分集导航，成片按各自所属分集导航。 */
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import EpisodeTag from '../ui/EpisodeTag';
import OverviewEmptyIcon from './OverviewEmptyIcon';
import SubjectImageCard from './SubjectImageCard';
import OverviewNavigateButton from './OverviewNavigateButton';
import { Clapperboard } from 'lucide-react';
import { projectOverviewShots } from '../../utils/projectOverviewShots';
import { latestEpisodeExports } from '../../utils/latestEpisodeExports';
import { projectOverviewMedia } from '../../utils/projectOverviewMedia';

const sections = [['storyboards', '分镜'], ['exports', '成片']];

function EpisodeStrip({ options, activeId, onSelect }) {
  const strip = useRef(null);
  const wheelTarget = useRef(null);

  useEffect(() => {
    const row = strip.current;
    function handleWheel(event) {
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) {
        wheelTarget.current = null;
        return;
      }
      const max = row.scrollWidth - row.clientWidth;
      if (max <= 0) return;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? row.clientWidth : 1;
      const delta = event.deltaY * unit;
      // 连续滚轮输入按目标位置累加，避免动画尚未结束时丢失滚动距离。
      const last = wheelTarget.current;
      const start = last && last.delta * delta > 0 && event.timeStamp - last.time < 180
        ? last.left : row.scrollLeft;
      const left = Math.max(0, Math.min(max, start + delta));
      if (Math.abs(left - row.scrollLeft) < 0.5) return;
      event.preventDefault();
      wheelTarget.current = { left, delta, time: event.timeStamp };
      row.scrollTo({ left, behavior: 'smooth' });
    }
    row.addEventListener('wheel', handleWheel, { passive: false });
    return () => row.removeEventListener('wheel', handleWheel);
  }, []);

  function select(value, index) {
    const row = strip.current;
    const tag = row.children[index];
    const bounds = row.getBoundingClientRect();
    const current = tag.getBoundingClientRect();
    const previous = tag.previousElementSibling?.getBoundingClientRect();
    const next = tag.nextElementSibling?.getBoundingClientRect();
    wheelTarget.current = null;
    // 相邻标签放不下时，保留点击项作为新一页的边界。
    if (current.right > bounds.right + 0.5 || (next && next.right > bounds.right + 0.5 && current.left >= bounds.left)) {
      row.scrollBy({ left: current.left - bounds.left, behavior: 'smooth' });
    } else if (current.left < bounds.left - 0.5 || (previous && previous.left < bounds.left - 0.5)) {
      row.scrollBy({ left: current.right - bounds.right, behavior: 'smooth' });
    }
    onSelect(value);
  }

  return <div ref={strip} className="flex min-w-0 items-center gap-[16px] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
    {options.map((episode, index) => <div key={episode.value} className="flex shrink-0">
      <EpisodeTag compact active={episode.value === activeId} title={episode.label} onClick={() => select(episode.value, index)}>{episode.label}</EpisodeTag>
    </div>)}
  </div>;
}

function CardViewport({ count, loading, resetKey, children }) {
  const viewport = useRef(null);
  useLayoutEffect(() => { viewport.current.scrollTop = 0; }, [resetKey]);
  useLayoutEffect(() => {
    // 分集请求期间沿用上一次的目标高度，避免先收起再展开。
    if (!loading || count) viewport.current.style.height = count > 4 ? '288px' : '140px';
  }, [count, loading]);
  return <div ref={viewport} className="h-[140px] overflow-y-auto transition-[height] duration-300 ease-in-out motion-reduce:transition-none">
    <div className="relative min-h-full">{children}</div>
  </div>;
}

export default function ProjectAssetOverview({ projectId, example, episodes = [], onOpenStoryboard, onOpenEditor }) {
  const loadMarkers = useRef({});
  const [episodeId, setEpisodeId] = useState(null);
  const episodeOptions = episodes.map((episode, index) => ({ value: String(episode.id), label: episode.title || episode.name || '第' + (index + 1) + '集' }));
  const activeId = episodeOptions.some((entry) => entry.value === episodeId) ? episodeId : episodeOptions[0]?.value;
  const { pages, read } = useProjectOverviewPages(projectId, activeId, example);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const section = entry.target.dataset.section;
        const page = pages[section];
        if (page?.cursor && !page.loading && !page.error) void read(section, page.cursor);
      }
    }, { rootMargin: '120px' });
    Object.values(loadMarkers.current).filter(Boolean).forEach(element => observer.observe(element));
    return () => observer.disconnect();
  }, [pages, read]);
  const episodeAction = (id, navigate) => {
    if (!navigate || id == null) return undefined;
    const index = episodes.findIndex(episode => String(episode.id) === String(id));
    return index < 0 ? undefined : () => navigate(index, episodes[index]);
  };
  const openEpisode = episodeAction(activeId, onOpenStoryboard);
  return <div className="w-[1000px] shrink-0 space-y-[16px]" style={{ marginBottom: 44, overflowAnchor: 'none' }}>
    {sections.map(([section, label]) => {
      const page = pages[section] || {};
      const loading = !page.initialized && !page.error || page.loading;
      const error = page.error;
      const rows = page.items || [];
      const items = section === 'storyboards' ? projectOverviewShots(rows).filter(item => String(item.episode_id) === activeId)
        : example ? rows : latestEpisodeExports(rows, episodes);
      return <section key={section} style={{ position: 'relative', borderRadius: '8px', padding: '16px', background: '#1D1E1E', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box', flexShrink: 0 }}>
        <header className="flex h-[24px] items-center justify-between gap-[12px]">
          <div className="flex min-w-0 items-center gap-[24px]"><h3 className="shrink-0 text-[14px] font-medium text-text-primary">{label}</h3>
            {section === 'storyboards' && <EpisodeStrip key={projectId} options={episodeOptions} activeId={activeId} onSelect={setEpisodeId} />}
          </div>
          {section === 'storyboards' && items.length > 0 && <OverviewNavigateButton label="打开当前分集分镜页面" disabled={!activeId || !onOpenStoryboard} onClick={openEpisode} />}
        </header>
        <CardViewport count={items.length} loading={loading} resetKey={section === 'storyboards' ? activeId : projectId}>
        {!items.length ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-[8px]" role={error ? 'alert' : 'status'} aria-live="polite">
          <OverviewEmptyIcon section={section} />
          <p className="text-[12px] leading-[16px] text-[#FFFFFF33]">{loading ? '正在加载…' : error ? '获取失败' : `暂无${label}`}</p>
        </div> : <div className="grid grid-cols-4 auto-rows-[140px] gap-[8px]">{items.map((item) => {
          // 概况契约的 finalized_media 是唯一采用结果；普通候选不能冒充定稿。
          const media = projectOverviewMedia(item, section);
          const { url, type } = media || {};
          const onClick = section === 'storyboards' ? openEpisode
            : episodeAction(item.episodeId ?? (episodes.length === 1 ? episodes[0].id : null), onOpenEditor);
          return <SubjectImageCard key={item.id} onClick={onClick} placeholder={<Clapperboard size={32} className="text-text-hint" />} subject={{ name: item.name || item.version_name || '未命名', imageUrl: type === 'image' ? url : null }}>
            {url && (type === 'video' || section === 'exports') ? <video className="h-full w-full object-cover" src={url} poster={media.poster_url} muted playsInline preload="metadata" /> : null}
          </SubjectImageCard>;
        })}</div>}
        <div ref={element => { loadMarkers.current[section] = element; }} data-section={section} aria-hidden="true" style={{ position: 'absolute', bottom: 0, height: 1, width: 1, pointerEvents: 'none' }} />
        </CardViewport>
      </section>;
    })}
  </div>;
}
