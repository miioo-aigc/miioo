/** 项目概况：分集切换、每镜头一个定稿位；复用主体卡、音频卡与跳转按钮。 */
import { useCallback, useEffect, useRef, useState } from 'react';
import EpisodeTag from '../ui/EpisodeTag';
import { assetManagementApi } from '../../api/assetManagement';
import { EmptyAssetState } from '../assets/AssetsEmptyState';
import { subscribeAssetChanges } from '../../utils/assetManagementEvents';
import CreationAudioResultCard from '../creation/CreationAudioResultCard';
import SubjectImageCard from './SubjectImageCard';
import OverviewNavigateButton from './OverviewNavigateButton';
import { Clapperboard } from 'lucide-react';
import { projectOverviewShots } from '../../utils/projectOverviewShots';

const sections = [['storyboards', '分镜'], ['audio', '音频'], ['exports', '成片']];
const list = (value) => Array.isArray(value) ? value : value?.items || [];
const urlOf = (item) => item?.media?.preview_url || item?.media?.original_url || item?.preview_url || item?.original_url || item?.url;

export default function ProjectAssetOverview({ projectId, episodes = [], onOpenStoryboard }) {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [episodeId, setEpisodeId] = useState(null);
  const generation = useRef(0);
  const load = useCallback(async () => {
    if (!projectId) { setData({}); setError(''); setLoading(false); return; }
    const version = ++generation.current;
    setLoading(true); setError(''); setData({});
    try {
      const next = await assetManagementApi.projects.assetOverview(projectId);
      if (version === generation.current) setData(next || {});
    } catch { if (version === generation.current) setError('获取失败'); }
    finally { if (version === generation.current) setLoading(false); }
  }, [projectId]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 项目切换时读取对应概况，隔离迟到响应。
    load();
    return () => { generation.current += 1; };
  }, [load]);
  useEffect(() => subscribeAssetChanges(({ domain }) => { if (domain === 'focus') load(); }), [load]);
  const episodeOptions = episodes.map((episode, index) => ({ value: String(episode.id), label: episode.title || episode.name || '第' + (index + 1) + '集' }));
  const activeId = episodeOptions.some((entry) => entry.value === episodeId) ? episodeId : episodeOptions[0]?.value;
  const openEpisode = () => {
    const index = episodes.findIndex((episode) => String(episode.id) === activeId);
    if (index >= 0) onOpenStoryboard?.(index, episodes[index]);
  };
  return <div className="w-[1000px] shrink-0 space-y-[16px]">
    {sections.map(([section, label]) => {
      const items = section === 'storyboards' ? projectOverviewShots(list(data[section])).filter((item) => String(item.episode_id) === activeId) : list(data[section]);
      return <section key={section} style={{ borderRadius: '8px', padding: '16px', background: '#1D1E1E', display: 'flex', flexDirection: 'column', gap: '12px', boxSizing: 'border-box', flexShrink: 0 }}>
        <header className="flex items-center justify-between gap-[12px]">
          <div className="flex min-w-0 items-center gap-[24px]"><h3 className="shrink-0 text-[14px] font-medium text-text-primary">{label}</h3>
            {section === 'storyboards' && <div className="flex min-w-0 items-center gap-[16px] overflow-x-auto">{episodeOptions.map((episode) => <EpisodeTag key={episode.value} compact active={episode.value === activeId} title={episode.label} onClick={() => setEpisodeId(episode.value)}>{episode.label}</EpisodeTag>)}</div>}
          </div>
          {section === 'storyboards' && <OverviewNavigateButton label="打开当前分集分镜页面" disabled={!activeId || !onOpenStoryboard} onClick={openEpisode} />}
        </header>
        {loading || error || !items.length ? <div className="flex min-h-[140px] flex-col items-center justify-center gap-[8px] py-[24px]" role={error ? 'alert' : 'status'} aria-live="polite">
          <EmptyAssetState mediaType={section === 'audio' ? 'audio' : section === 'exports' ? 'video' : 'image'} />
          <p className="text-[12px] text-text-hint">{loading ? '正在加载…' : error ? '获取失败' : `暂无${label}`}</p>
        </div> : <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-[8px]">{items.map((item) => {
          // 概况契约的 finalized_media 是唯一采用结果；普通候选不能冒充定稿。
          const media = section === 'storyboards' ? item.finalized_media : item;
          const url = urlOf(media);
          const type = media?.media_type || media?.media?.content_type?.split('/')[0];
          if (section === 'audio') return <div key={item.id} className="h-[140px] min-w-0"><CreationAudioResultCard id={item.id} playbackKey={'overview-' + projectId + '-' + item.id} status="done" audioUrl={url} prompt={item.name || ''} showFavorite={false} showSelection={false} actions={null} height="100%" retainUnavailableLayout bordered /></div>;
          return <SubjectImageCard key={item.id} placeholder={<Clapperboard size={32} className="text-text-hint" />} subject={{ name: item.name || item.version_name || '未命名', imageUrl: type === 'image' ? url : null }}>
            {url && (type === 'video' || section === 'exports') ? <video className="h-full w-full object-cover" src={url} muted playsInline preload="metadata" /> : null}
          </SubjectImageCard>;
        })}</div>}
      </section>;
    })}
  </div>;
}
