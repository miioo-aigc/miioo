import { useProjectOverviewPages } from "../../hooks/useProjectOverviewPages";
/** 项目概况：分集切换、每镜头一个定稿位；复用主体卡、音频卡与跳转按钮。
 * 2026-12-07：媒体卡接入共享详情；空位不可点击，动作使用媒体显式资源引用。 */
import { useEffect, useRef, useState } from 'react';
import EpisodeTag from '../ui/EpisodeTag';
import OverviewEmptyIcon from './OverviewEmptyIcon';
import CreationAudioResultCard from '../creation/CreationAudioResultCard';
import SubjectImageCard from './SubjectImageCard';
import OverviewNavigateButton from './OverviewNavigateButton';
import { Clapperboard } from 'lucide-react';
import { projectOverviewShots } from '../../utils/projectOverviewShots';
import { projectOverviewMedia } from '../../utils/projectOverviewMedia';
import ProjectOverviewMediaDetail from './ProjectOverviewMediaDetail';

const sections = [['storyboards', '分镜'], ['audio', '音频'], ['exports', '成片']];
const list = (value) => Array.isArray(value) ? value : value?.items || [];

export default function ProjectAssetOverview({ projectId, episodes = [], onOpenStoryboard }) {
  const loadMarkers = useRef({});
  const [episodeId, setEpisodeId] = useState(null);
  const [detail, setDetail] = useState(null);
  const episodeOptions = episodes.map((episode, index) => ({ value: String(episode.id), label: episode.title || episode.name || '第' + (index + 1) + '集' }));
  const activeId = episodeOptions.some((entry) => entry.value === episodeId) ? episodeId : episodeOptions[0]?.value;
  const { pages, read } = useProjectOverviewPages(projectId, activeId);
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
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 切换项目/分集后永久关闭旧详情，避免返回时重新打开。
    setDetail(null);
  }, [projectId, activeId]);
  const openEpisode = () => {
    const index = episodes.findIndex((episode) => String(episode.id) === activeId);
    if (index >= 0) onOpenStoryboard?.(index, episodes[index]);
  };
  return <div className="w-[1000px] shrink-0 space-y-[16px]" style={{ marginBottom: 44 }}>
    {sections.map(([section, label]) => {
      const page = pages[section] || {};
      const loading = !page.initialized && !page.error || page.loading;
      const error = page.error;
      const data = { [section]: page.items || [] };
      const items = section === 'storyboards' ? projectOverviewShots(list(data[section])).filter((item) => String(item.episode_id) === activeId) : list(data[section]);
      return <section key={section} style={{ position: 'relative', borderRadius: '8px', padding: '16px', background: '#1D1E1E', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box', flexShrink: 0 }}>
        <header className="flex items-center justify-between gap-[12px]">
          <div className="flex min-w-0 items-center gap-[24px]"><h3 className="shrink-0 text-[14px] font-medium text-text-primary">{label}</h3>
            {section === 'storyboards' && <div className="flex min-w-0 items-center gap-[16px] overflow-x-auto">{episodeOptions.map((episode) => <EpisodeTag key={episode.value} compact active={episode.value === activeId} title={episode.label} onClick={() => setEpisodeId(episode.value)}>{episode.label}</EpisodeTag>)}</div>}
          </div>
          {section === 'storyboards' && items.length > 0 && <OverviewNavigateButton label="打开当前分集分镜页面" disabled={!activeId || !onOpenStoryboard} onClick={openEpisode} />}
        </header>
        {!items.length ? <div className="flex flex-col items-center justify-center gap-[8px] py-[24px]" role={error ? 'alert' : 'status'} aria-live="polite">
          <OverviewEmptyIcon section={section} />
          <p className="text-[12px] leading-[16px] text-[#FFFFFF33]">{loading ? '正在加载…' : error ? '获取失败' : `暂无${label}`}</p>
        </div> : <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[8px]">{items.map((item) => {
          // 概况契约的 finalized_media 是唯一采用结果；普通候选不能冒充定稿。
          const media = projectOverviewMedia(item, section);
          const { url, type } = media || {};
          const openDetail = media ? () => setDetail({ projectId, episodeId: activeId, media }) : undefined;
          if (section === 'audio') return <div key={item.id} className="h-[140px] min-w-0"><CreationAudioResultCard id={item.id} playbackKey={'overview-' + projectId + '-' + item.id} status="done" audioUrl={url} prompt={item.name || ''} onCardClick={openDetail} showSaveToAsset={false} showSelection={false} actions={null} height="100%" retainUnavailableLayout bordered /></div>;
          return <SubjectImageCard key={item.id} onClick={openDetail} placeholder={<Clapperboard size={32} className="text-text-hint" />} subject={{ name: item.name || item.version_name || '未命名', imageUrl: type === 'image' ? url : null }}>
            {url && (type === 'video' || section === 'exports') ? <video className="h-full w-full object-cover" src={url} muted playsInline preload="metadata" /> : null}
          </SubjectImageCard>;
        })}</div>}
        <div ref={element => { loadMarkers.current[section] = element; }} data-section={section} aria-hidden="true" style={{ position: 'absolute', bottom: 0, height: 1, width: 1, pointerEvents: 'none' }} />
      </section>;
    })}
    {detail && detail.projectId === projectId && detail.episodeId === activeId && <ProjectOverviewMediaDetail key={projectId + ':' + activeId} media={detail.media} onClose={() => setDetail(null)} />}
  </div>;
}
