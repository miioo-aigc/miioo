import HomeSloganText from './HomeSloganText';
import HomeVideoComposer from './HomeVideoComposer';
import { Button } from '../ui';
import './HomeComparisonContent.css';

/** 两版共用内容中心线，页面只传入项目动作和创作交接回调。 */
export default function HomeComparisonContent({ variant, onCreateCanvas, onCreateStoryboard, ...composerProps }) {
  return (
    <div className={`home-comparison home-comparison--${variant}`}>
      <div className="home-comparison__main">
        <div className="home-comparison__composer">
          <div className="home-comparison__slogan"><HomeSloganText inFlow /></div>
          <HomeVideoComposer {...composerProps} />
        </div>
      </div>
      {variant === 'b' && (
        <div className="home-comparison__cards">
          <Button variant="secondary" className="home-comparison__card" onClick={onCreateCanvas} contentClassName="home-comparison__card-content"><span className="home-comparison__cover" aria-hidden="true" /><span className="home-comparison__card-title">新建画布项目</span></Button>
          <Button variant="secondary" className="home-comparison__card" onClick={onCreateStoryboard} contentClassName="home-comparison__card-content"><span className="home-comparison__cover" aria-hidden="true" /><span className="home-comparison__card-title">新建故事板项目</span></Button>
          <div className="home-comparison__card home-comparison__example"><span className="home-comparison__cover" aria-hidden="true" /><span className="home-comparison__card-title">画布项目实例</span></div>
          <div className="home-comparison__card home-comparison__example"><span className="home-comparison__cover" aria-hidden="true" /><span className="home-comparison__card-title">故事板项目实例</span></div>
        </div>
      )}
    </div>
  );
}
