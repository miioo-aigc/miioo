import { useEffect, useRef } from 'react';
import {
  ASSET_CARD_GRID_GAP,
  ASSET_CARD_MAX_WIDTH,
  ASSET_CARD_MIN_WIDTH,
  getAssetFolderGridSizing,
} from './AssetFolderGridSizing';

/** 按最小宽度确定列数，均分空间并限制上限；数量不足时仍保留空列。 */
export default function AssetFolderGrid({
  children,
  className = '',
  gap = ASSET_CARD_GRID_GAP,
  columns,
  minCardWidth = ASSET_CARD_MIN_WIDTH,
  maxCardWidth = ASSET_CARD_MAX_WIDTH,
}) {
  const gridRef = useRef(null);

  useEffect(() => {
    if (columns) return undefined;
    const grid = gridRef.current;
    const observer = new ResizeObserver(([entry]) => {
      const { columns, cardWidth } = getAssetFolderGridSizing(
        entry.contentRect.width,
        gap,
        minCardWidth,
        maxCardWidth,
      );
      grid.style.setProperty('--asset-folder-columns', `repeat(${columns}, ${cardWidth}px)`);
    });
    observer.observe(grid);
    return () => observer.disconnect();
  }, [columns, gap, maxCardWidth, minCardWidth]);

  const maxTrack = Number.isFinite(maxCardWidth) ? `${maxCardWidth}px` : '1fr';

  return (
    <div
      ref={gridRef}
      className={`grid items-start justify-start ${className}`}
      style={{ gridTemplateColumns: columns ? 'repeat(' + columns + ', minmax(0, 1fr))' : `var(--asset-folder-columns, repeat(auto-fill, minmax(min(${minCardWidth}px, 100%), ${maxTrack})))`, gap }}
    >
      {children}
    </div>
  );
}
