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
          <Button variant="secondary" className="home-comparison__card" onClick={onCreateCanvas}>新建画布项目</Button>
          <Button variant="secondary" className="home-comparison__card" onClick={onCreateStoryboard}>新建故事板项目</Button>
          <div className="home-comparison__card home-comparison__example">画布项目实例</div>
          <div className="home-comparison__card home-comparison__example">故事板项目实例</div>
        </div>
      )}
    </div>
  );
}
