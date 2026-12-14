export const ONELINK_CALLBACK_PATH = '/onelink/callback';
const FLOW_KEY = 'mio:onelink-flow';
const FLOW_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const CALLBACK_MESSAGES = {
  unauthorized: '你已取消万联授权，可以重新登录。',
  invalid_token: '万联授权结果无法验证，请重新登录。',
  account_disabled: '此账号已停用，请联系管理员。',
  invalid_state: '万联授权已失效或未完成，请重新登录。',
  session_required: '请重新登录原账号后再关联万联。',
};

export function onelinkReturnPath(flowId) {
  return `${ONELINK_CALLBACK_PATH}?flow=${flowId}`;
}

export function getActiveOnelinkFlow(browser = window) {
  try {
    const flow = JSON.parse(browser.localStorage.getItem(FLOW_KEY));
    return flow && FLOW_ID.test(flow.id) && flow.expiresAt > Date.now() ? flow : null;
  } catch {
    return null;
  }
}

export function getOwnedOnelinkFlow(browser = window) {
  const active = getActiveOnelinkFlow(browser);
  return active && active.id === browser.sessionStorage.getItem(FLOW_KEY) ? active : null;
}

export function requireOnelinkFlow(flowId) {
  const flow = getOwnedOnelinkFlow();
  if (!flow || flow.id !== flowId) {
    throw Object.assign(new Error('本次万联授权已变化，请返回首页重新登录。'), { code: 'ONELINK_FLOW_CHANGED' });
  }
  return flow;
}

export function rememberOnelinkFlow(flow, browser = window) {
  browser.sessionStorage.setItem(FLOW_KEY, flow.id);
  browser.localStorage.setItem(FLOW_KEY, JSON.stringify(flow));
}

export function forgetOnelinkFlow(flowId, browser = window) {
  if (getActiveOnelinkFlow(browser)?.id === flowId) browser.localStorage.removeItem(FLOW_KEY);
  if (browser.sessionStorage.getItem(FLOW_KEY) === flowId) browser.sessionStorage.removeItem(FLOW_KEY);
}

export function captureOnelinkCallback(browser) {
  const url = new URL(browser.location.href);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const results = url.searchParams.getAll('onelink_result');
  const fallback = path === '/' && results.length === 1 && results[0] === 'invalid_state';
  if (path !== ONELINK_CALLBACK_PATH && path !== '/auth/onelink/callback' && !fallback) return null;

  const flow = getOwnedOnelinkFlow(browser);
  const matchesFlow = flow && (fallback || url.searchParams.getAll('flow').length === 1
    && url.searchParams.get('flow') === flow.id);
  const result = results.length === 0 ? 'resume' : results.length === 1 ? results[0] : null;
  const sessionResult = result === 'logged_in' || result === 'bound';
  const allowed = sessionResult || result === 'choose_account' || result === 'confirm_bind'
    || result === 'resume' || Object.hasOwn(CALLBACK_MESSAGES, result);
  const clean = [...url.searchParams.keys()].every(key => key === 'flow' || key === 'onelink_result');
  if (path === '/auth/onelink/callback' || (!matchesFlow && !sessionResult) || !allowed || !clean) {
    browser.history.replaceState(null, '', ONELINK_CALLBACK_PATH);
    return { result: 'invalid_state' };
  }

  if (!matchesFlow) {
    // A navigation to a new tab can still have a valid Session cookie.
    // Only the existing identity is checked here; candidate choices need their owner.
    browser.history.replaceState(null, '', ONELINK_CALLBACK_PATH);
    return { result };
  }
  if (sessionResult) {
    browser.history.replaceState(null, '', ONELINK_CALLBACK_PATH);
    return { flowId: flow.id, intent: flow.intent, result };
  }
  // Retain only the non-secret flow marker and known result so reload can restore the view.
  const returnPath = onelinkReturnPath(flow.id);
  browser.history.replaceState(null, '', result === 'resume' ? returnPath : `${returnPath}&onelink_result=${result}`);
  return { flowId: flow.id, intent: flow.intent, result };
}
