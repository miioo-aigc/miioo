import HomeProjectCards from './HomeProjectCards';
import HomeSloganText from './HomeSloganText';
import HomeVideoComposer from './HomeVideoComposer';
import './HomeComparisonContent.css';

/** 定稿首页布局；四张卡片启用倾斜与手型光标。 */
export default function HomeComparisonContent({ onCreateCanvas, onCreateStoryboard, recentProjects, onOpenProject, ...composerProps }) {
  return (
    <div className="home-comparison home-comparison--b">
      <div className="home-comparison__main">
        <div className="home-comparison__composer">
          <div className="home-comparison__slogan"><HomeSloganText inFlow /></div>
          <HomeVideoComposer {...composerProps} />
        </div>
      </div>
      <HomeProjectCards projects={recentProjects.items} loading={recentProjects.loading} error={recentProjects.error} onRetry={recentProjects.reload} onCreateCanvas={onCreateCanvas} onCreateStoryboard={onCreateStoryboard} onOpenProject={onOpenProject} />
    </div>
  );
}
