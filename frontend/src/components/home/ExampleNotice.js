import { showGlobalToast, useToastStore } from '../../stores/toastStore';

const message = '正在为您打开官方示例项目，请稍等';

export function startExampleNotice() {
  if (useToastStore.getState().toast?.message === message) return false;
  showGlobalToast(message, 'info', { duration: 30000 });
  return true;
}

export function finishExampleNotice() {
  const { toast, hideToast } = useToastStore.getState();
  if (toast?.message === message) hideToast();
}
