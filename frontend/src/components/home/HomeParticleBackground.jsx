/**
 * @file HomeParticleBackground.jsx
 * @structure-index
 * 展示：首页规则网点，指针附近网点原位高亮并在移开后淡出。
 * 生命周期：尺寸重绘、全局指针观测、隐藏暂停和帧循环清理。
 * 边界：装饰画布不拦截点击，不依赖页面业务状态。
 * 更新记录：2026-12-09 网点交互替代蓝色粒子光雾。
 * 2026-12-16 网点独立计时，沿指针轨迹加速淡出。
 */
import { useEffect, useRef } from 'react';
import './HomeParticleBackground.css';

const GAP = 16;
const RADIUS = 175;
const EDGE_TRAIL_MS = 100;
const CENTER_TRAIL_MS = 300;

export default function HomeParticleBackground() {
  const canvasRef = useRef(null);
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return undefined;
    let width = 0, height = 0, frame = 0;
    let active = false;
    let pointerX = 0, pointerY = 0;
    let currentX = 0, currentY = 0;
    let initialized = false;
    let dots = [];
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const paint = () => {
      ctx.clearRect(0, 0, width, height);
      for (const dot of dots) {
        ctx.fillStyle = 'rgba(104, 128, 169, 0.35)';
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, .75, 0, Math.PI * 2);
        ctx.fill();
        if (dot.glow < .003) continue;
        const strength = dot.glow;
        ctx.fillStyle = 'rgba(57, 131, 255,' + strength * .08 + ')';
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, 3 + strength * 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(119, 182, 255,' + strength * .9 + ')';
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, .8 + strength * .7, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    const update = (immediate, now = performance.now()) => {
      currentX += (pointerX - currentX) * (immediate ? 1 : .5);
      currentY += (pointerY - currentY) * (immediate ? 1 : .5);
      let pending = active && Math.hypot(pointerX - currentX, pointerY - currentY) > .2;
      for (const dot of dots) {
        const distance = Math.hypot(dot.x - currentX, dot.y - currentY);
        const target = active ? Math.max(0, 1 - distance / RADIUS) ** 2 : 0;
        if (immediate || target >= dot.glow) {
          dot.glow = target;
          dot.fadeStart = null;
        } else {
          // 从离开时的亮度开始衰减，持续移动时也不重置计时。
          if (dot.fadeStart === null) {
            dot.fadeStart = now;
            dot.peak = dot.glow;
          }
          // 高亮强度是距离权重的平方，开方还原离开时的径向位置。
          const duration = EDGE_TRAIL_MS + (CENTER_TRAIL_MS - EDGE_TRAIL_MS) * Math.sqrt(dot.peak);
          const t = Math.min(1, (now - dot.fadeStart) / duration);
          dot.glow = Math.max(target, dot.peak * (1 - t * t));
          if (dot.glow - target <= .003) {
            dot.glow = target;
            dot.fadeStart = null;
          }
        }
        if (Math.abs(target - dot.glow) > .003) pending = true;
      }
      paint();
      return pending;
    };
    const animate = now => {
      frame = 0;
      if (!document.hidden && update(motion.matches, now)) frame = requestAnimationFrame(animate);
    };
    const schedule = () => {
      if (!frame && !document.hidden) frame = requestAnimationFrame(animate);
    };
    const resize = () => {
      const box = canvas.getBoundingClientRect();
      if (!box.width || !box.height) return;
      width = box.width; height = box.height;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      dots = [];
      for (let y = GAP / 2; y < height; y += GAP) {
        for (let x = GAP / 2; x < width; x += GAP) {
          dots.push({ x, y, glow: 0, peak: 0, fadeStart: null });
        }
      }
      update(true);
    };
    const move = event => {
      if (event.pointerType === 'touch') return;
      const rect = canvas.getBoundingClientRect();
      pointerX = event.clientX - rect.left; pointerY = event.clientY - rect.top;
      active = pointerX >= 0 && pointerX <= width && pointerY >= 0 && pointerY <= height;
      if (!initialized) { currentX = pointerX; currentY = pointerY; initialized = true; }
      schedule();
    };
    const leave = () => { active = false; initialized = false; schedule(); };
    const visibility = () => {
      if (document.hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; active = false; }
      else { update(true); }
    };
    const preference = () => { update(true); };
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);
    // Observe pointer movement above the page content without capturing its input.
    window.addEventListener('pointermove', move, { passive: true });
    document.documentElement.addEventListener('pointerleave', leave);
    window.addEventListener('blur', leave);
    document.addEventListener('visibilitychange', visibility);
    motion.addEventListener('change', preference);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener('pointermove', move);
      document.documentElement.removeEventListener('pointerleave', leave);
      window.removeEventListener('blur', leave);
      document.removeEventListener('visibilitychange', visibility);
      motion.removeEventListener('change', preference);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return <canvas ref={canvasRef} className="home-particle-background" aria-hidden="true" />;
}
