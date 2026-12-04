import { useState, useEffect, useCallback } from 'react';

/**
 * 详情图弹窗统一尺寸：保持 3:2，最大占视口 90%，最小为 1200×800。
 *
 * scaleContent=false 返回实际容器尺寸，scale 固定为 1，内部控件不随窗口放大。
 */
export function useModalSize(baseWidth = 1200, baseHeight = 800, scaleContent = true) {
  const calc = useCallback(() => {
    const scale = Math.min(
      0.9 * window.innerWidth / baseWidth,
      0.9 * window.innerHeight / baseHeight,
    );
    // 详情模式仅调整容器，控件保持实际尺寸；旧调用保留整体缩放。
    if (!scaleContent) {
      return { width: baseWidth * scale, height: baseHeight * scale, scale: 1 };
    }
    const displayScale = Math.max(scale, 1);
    return {
      width: baseWidth,
      height: baseHeight,
      scale: displayScale,
    };
  }, [baseHeight, baseWidth, scaleContent]);
  const [size, setSize] = useState(calc);
  useEffect(() => {
    const handler = () => setSize(calc());
    window.addEventListener('resize', handler);
    return () => window.removeEventListener('resize', handler);
  }, [calc]);
  return size;
}
