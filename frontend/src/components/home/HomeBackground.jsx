/** 定稿首页背景：玻璃镜面与350px鼠标交互网点。 */
import HomeParticleBackground from './HomeParticleBackground';
import HomeGlassBackground from './HomeGlassBackground';
export default function HomeBackground({ isHome }) {
  return isHome ? <><HomeGlassBackground /><HomeParticleBackground /></> : <div className="absolute inset-0 bg-neutral-400" />;
}
