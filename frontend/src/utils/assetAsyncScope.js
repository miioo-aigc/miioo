/** Revokes local consumption of a result, never cancels a server-side operation. */
export function createAssetAsyncScope(isAccountCurrent = () => true) {
  let active = true;
  const controllers = new Set();
  return {
    capture() {
      const controller = new AbortController();
      controllers.add(controller);
      return {
        signal: controller.signal,
        cancel: () => controller.abort(),
        isCurrent: () => active && !controller.signal.aborted && isAccountCurrent(),
        release: () => controllers.delete(controller),
      };
    },
    dispose() {
      active = false;
      controllers.forEach((controller) => controller.abort());
      controllers.clear();
    },
  };
}
