import { authFetch, getAuthSessionGeneration } from './request';
import { createTrialEligibilitySession } from '../utils/TrialEligibilitySession';

const BASE = import.meta.env.VITE_API_BASE_URL || '';

function shouldRemind(data) {
  if (!['eligible', 'claimed', 'ineligible', 'dismissed'].includes(data?.status)) {
    throw new Error('试用资格响应无效');
  }
  return data.status === 'eligible';
}
export async function apiGetTrialEligibility({ signal } = {}) {
  const response = await authFetch(BASE + '/api/v1/me/trial', {
    signal, cache: 'no-store',
  });
  if (!response.ok) throw new Error('试用资格暂时无法读取');
  return shouldRemind(await response.json());
}

// 只在内存缓存；刷新重新读取，同会话的页面入口共享请求及结果。
const trialSession = createTrialEligibilitySession(apiGetTrialEligibility, getAuthSessionGeneration);
export function apiGetSessionTrialEligibility(identity, session) {
  return trialSession.read(identity, session);
}

/** 仅保存本人提醒偏好，不创建或修改福利领取记录。 */
export async function apiDismissTrialReminder({ signal } = {}) {
  const session = getAuthSessionGeneration();
  const response = await authFetch(BASE + '/api/v1/me/trial/dismiss-reminder', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: '{}',
  });
  if (!response.ok) throw new Error('关闭提醒失败，请稍后重试');
  const data = await response.json();
  if (shouldRemind(data)) throw new Error('服务端未确认关闭提醒，请重试');
  trialSession.dismiss(session);
}
