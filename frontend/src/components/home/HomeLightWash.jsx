import { useEffect, useRef } from 'react';
import * as THREE from 'three';

// 屏幕空间的柔光带：随纵向位置弯曲，宽度、亮度和移动速度各自变化。
const fragmentShader = `
  uniform float time;
  varying vec2 point;

  float beam(float delta, float width) {
    float d = delta / (2.0 * width);
    return exp(-d * d);
  }

  void main() {
    float y = point.y;
    float x = point.x + .012 * sin(4.0*y + time*.29) + .006 * cos(8.0*y - time*.19);
    float cool = .44 - .105*y + .033*sin(.26*time + y);
    float warm = .663 - .044*y + .025*sin(.34*time - 1.7*y);
    float seam = .564 - .056*y + .024*cos(.31*time + 2.0*y);
    vec3 color = vec3(.005, .013, .021);
    color += vec3(.04,.22,.23) * beam(x-cool, .142) * (.63 + .37*y);
    color += vec3(.06,.21,.40) * beam(x-cool-.047, .151+.012*sin(.37*time)) * (1.0-.66*y);
    color += vec3(.16,.15,.18) * beam(x-cool+.086-.058*y, .026+.012*y) * (.72+.23*cos(.5*time));
    color += vec3(.41,.13,.073) * beam(x-warm, .086+.012*cos(.42*time)) * (.64+.36*sin(3.0*y));
    color += vec3(.28,.16,.32) * beam(x-seam, .097) * (1.0-.68*y);
    color += vec3(.013,.15,.28) * beam(x-.92-.024*cos(.24*time)-.04*y, .087) * (1.0-.55*y);
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** 仅为新建卡片生成旧版多色漫反射，独立于顶部青色融球。 */
export default function HomeLightWash() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas.getContext('webgl2', { alpha: false, depth: false });
    if (!context) return;
    const renderer = new THREE.WebGLRenderer({ canvas, context });
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const geometry = new THREE.PlaneGeometry(2, 2);
    const time = { value: 0 };
    const material = new THREE.ShaderMaterial({
      uniforms: { time },
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 point;
        void main() {
          point = vec2(uv.x, 1.0 - uv.y);
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader,
    });
    const quad = new THREE.Mesh(geometry, material);
    quad.frustumCulled = false;
    scene.add(quad);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let last = 0;
    // 在绘制完成后取一条低分辨率色带，供两张新建卡片共用。
    let lastReflection = -Infinity;
    const render = () => {
      if (time.value - lastReflection < .1) return;
      // 两张卡片共用光源；静态档沿用上一帧，减少跨画布拷贝。
      const mode = canvas.parentElement?.querySelector('[data-light-mode]')?.dataset.lightMode;
      if (lastReflection !== -Infinity && (mode === 'static' || (mode === 'limited' && time.value - lastReflection < .2))) return;
      renderer.render(scene, camera);
      lastReflection = time.value;
      canvas.parentElement?.querySelectorAll('canvas[data-home-reflection]').forEach(surface => {
        surface.getContext('2d')?.drawImage(canvas, 0, 0, surface.width, surface.height);
      });
    };
    const refreshReflection = () => {
      lastReflection = -Infinity;
      if (!document.hidden && !context.isContextLost()) render();
    };
    const tick = now => {
      if (now - last >= 100) {
        time.value += Math.min(now - last, 200) / 1000;
        last = now;
        render();
      }
      frame = requestAnimationFrame(tick);
    };
    const sync = () => {
      cancelAnimationFrame(frame);
      if (document.hidden || context.isContextLost()) return;
      refreshReflection();
      last = performance.now();
      if (!motion.matches) frame = requestAnimationFrame(tick);
    };
    const lost = () => {
      cancelAnimationFrame(frame);
    };
    renderer.setSize(96, 24, false);
    sync();
    document.addEventListener('home-reflection-ready', refreshReflection);
    document.addEventListener('visibilitychange', sync);
    motion.addEventListener('change', sync);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', sync);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('home-reflection-ready', refreshReflection);
      document.removeEventListener('visibilitychange', sync);
      motion.removeEventListener('change', sync);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', sync);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);
  return <canvas ref={ref} hidden aria-hidden="true" />;
}
