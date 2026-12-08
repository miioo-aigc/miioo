export const STORYBOARD_ROW_INTERACTIVE_SELECTOR = [
  'button',
  'input',
  'textarea',
  'select',
  '[role="button"]',
  '[contenteditable="true"]',
  '[data-storyboard-row-interactive="true"]',
].join(', ');

export function isStoryboardRowInteractiveTarget(target) {
  return Boolean(target?.closest?.(STORYBOARD_ROW_INTERACTIVE_SELECTOR));
}
