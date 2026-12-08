export const PARAM_MENU_VISIBLE_ITEMS = 5.5;
export const PARAM_MENU_ITEM_HEIGHT = 34;
export const PARAM_MENU_VERTICAL_PADDING = 8;

export function getParamMenuScrollStyle(optionCount) {
  if (optionCount <= 5) return { maxHeight: 'none', overflowY: 'visible' };
  return {
    maxHeight: `${PARAM_MENU_VISIBLE_ITEMS * PARAM_MENU_ITEM_HEIGHT + PARAM_MENU_VERTICAL_PADDING}px`,
    overflowY: 'auto',
  };
}
