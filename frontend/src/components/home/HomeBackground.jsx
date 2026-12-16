/** 首页顶部渐变与鼠标交互网点。 */
import HomeParticleBackground from './HomeParticleBackground';
import HomeLightWash from './HomeLightWash';
// import HomeGlassBackground from './HomeGlassBackground';

export default function HomeBackground({ isHome }) {
  if (!isHome) return <div className="absolute inset-0 bg-neutral-400" />;
  return (
    <div className="absolute inset-0 pointer-events-none" aria-hidden="true" style={{ backgroundColor: '#111111' }}>
      {/* <HomeGlassBackground /> */}
      <div id="home-top-wash"><HomeLightWash /></div>
      <HomeParticleBackground />
    </div>
  );
}
