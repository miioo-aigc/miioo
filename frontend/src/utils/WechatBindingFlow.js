export const WECHAT_BINDING_CALLBACK = '/auth/wechat/link-complete';
const MESSAGE_TYPE = 'mio:wechat-binding-complete';

const ERROR_MESSAGES = {
  ACCOUNT_DISABLED: '当前账号已停用，请联系管理员。',
  SESSION_REQUIRED: '请重新登录原账号后再绑定微信。',
  WECHAT_ALREADY_BOUND: '这个微信或当前账号已有关联，请核对后重试。',
  WECHAT_UNAVAILABLE: '微信绑定暂不可用，请稍后重试。',
  WECHAT_AUTH_FAILED: '微信授权未完成，请重新扫码。',
};

export function notifyWechatBindingResult(browser = window) {
  const params = new URLSearchParams(browser.location.search);
  const error = params.has('error') ? params.get('error') : null;
  const code = params.has('wechat_result') ? 'WECHAT_AUTH_FAILED' : error;
  const errorCode = code === null || Object.hasOwn(ERROR_MESSAGES, code) ? code : 'WECHAT_AUTH_FAILED';
  browser.history.replaceState(null, '', WECHAT_BINDING_CALLBACK);
  if (browser.parent !== browser) {
    browser.parent.postMessage({ type: MESSAGE_TYPE, errorCode }, browser.location.origin);
  }
}

export function readWechatBindingResult(event, frame, origin) {
  if (!frame || event.source !== frame || event.origin !== origin || event.data?.type !== MESSAGE_TYPE) return null;
  const { errorCode } = event.data;
  if (errorCode === null) return { error: null };
  return { error: Object.hasOwn(ERROR_MESSAGES, errorCode) ? ERROR_MESSAGES[errorCode] : ERROR_MESSAGES.WECHAT_AUTH_FAILED };
}

export function wechatBindingErrorMessage(error) {
  return Object.hasOwn(ERROR_MESSAGES, error.code) ? ERROR_MESSAGES[error.code] : error.message;
}
