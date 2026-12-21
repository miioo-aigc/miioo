import { useLayoutEffect, useRef } from 'react';
import HomeProjectCards from './HomeProjectCards';
import HomeSloganText, { sloganEndMs } from './HomeSloganText';
import HomeVideoComposer from './HomeVideoComposer';
import './HomeComparisonContent.css';

/** 定稿首页布局；四张卡片启用倾斜与手型光标。 */
export default function HomeComparisonContent({ onCreateCanvas, onCreateStoryboard, recentProjects, onOpenProject, ...composerProps }) {
  const composerRef = useRef(null);
  useLayoutEffect(() => {
    const composer = composerRef.current;
    const wash = document.getElementById('home-top-wash');
    if (!wash) return;
    const syncHeight = () => {
      const height = composer.getBoundingClientRect().top - wash.getBoundingClientRect().top;
      wash.style.height = `${Math.max(0, height)}px`;
    };
    const observer = new ResizeObserver(syncHeight);
    observer.observe(composer);
    observer.observe(wash.parentElement);
    document.addEventListener('scroll', syncHeight, true);
    syncHeight();
    return () => {
      observer.disconnect();
      document.removeEventListener('scroll', syncHeight, true);
      wash.style.removeProperty('height');
    };
  }, []);

  return (
    <div className="home-comparison home-comparison--b">
      <div className="home-comparison__main">
        <div ref={composerRef} className="home-comparison__composer" style={{ '--slogan-end': `${sloganEndMs}ms` }}>
          <div className="home-comparison__slogan"><HomeSloganText inFlow /></div>
          <HomeVideoComposer {...composerProps} />
        </div>
      </div>
      <HomeProjectCards ownerId={composerProps.ownerId} onLogin={composerProps.onLoginClick} projects={recentProjects.items} loading={recentProjects.loading} error={recentProjects.error} onRetry={recentProjects.reload} onCreateCanvas={onCreateCanvas} onCreateStoryboard={onCreateStoryboard} onOpenProject={onOpenProject} />
    </div>
  );
}
