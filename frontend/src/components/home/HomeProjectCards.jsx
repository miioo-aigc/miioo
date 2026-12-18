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
export default function HomeProjectCards({ projects = [], loading, error, onRetry, onCreateCanvas, onCreateStoryboard, onOpenProject, officialExamples }) {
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
      const ready = !card.official || card.projectId != null;
      const edited = projectEditedTime(card);
      // Match the canvas tab: normalized project cover, then its shared default cover.
      const cover = card.kind === 'canvas' && !card.official
        ? normalizeImageUrl(card.cover) || defaultCover
        : card.cover;
      return <button key={card.id} type="button" disabled={!ready} className="home-comparison__card home-comparison__example" onClick={() => onOpenProject?.(card.official ? { ...card, id: card.projectId, project_type: card.kind === 'canvas' ? 'canvas' : 'storyboard' } : card)}>
        {cover ? <img className="home-comparison__cover" src={cover} alt="" /> : <img className="home-comparison__placeholder-icon" src={card.kind === 'canvas' ? canvasIcon : storyboardIcon} alt="" />}
        <span className="home-comparison__card-copy"><span className="home-comparison__card-title">{card.name}</span><span className="home-comparison__card-description">{card.official ? (ready ? '官方示例' : '官方示例 · 敬请期待') : (edited ? <time dateTime={edited.replace(' ', 'T') + '+08:00'}>{edited.slice(0, 16)}</time> : '最近编辑时间未知')}</span></span>
      </button>;
    })}
  </div>;
}
