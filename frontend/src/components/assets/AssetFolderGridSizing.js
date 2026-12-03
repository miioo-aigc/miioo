export const ASSET_CARD_GRID_GAP = 16;
export const ASSET_CARD_MIN_WIDTH = 216;
export const ASSET_CARD_MAX_WIDTH = 270;
export const ASSET_CARD_ASPECT_RATIO = '3 / 2';

export function getAssetFolderGridSizing(
  width,
  gap = ASSET_CARD_GRID_GAP,
  minCardWidth = ASSET_CARD_MIN_WIDTH,
  maxCardWidth = ASSET_CARD_MAX_WIDTH,
) {
  const columns = Math.max(1, Math.floor((width + gap) / (minCardWidth + gap)));
  const cardWidth = Math.max(0, Math.min(maxCardWidth, (width - (columns - 1) * gap) / columns));
  return { columns, cardWidth };
}
