import { authFetch } from './request';

const BASE = import.meta.env.VITE_API_BASE_URL;

/** 建议契约，待后端上线；不回退到配置状态或模拟资格。 */
export async function apiGetTrialEligibility({ signal } = {}) {
  const response = await authFetch(BASE + '/api/users/me/trial-eligibility', {
    signal, cache: 'no-store',
  });
  if (!response.ok) throw new Error('试用资格暂时无法读取');
  const data = await response.json();
  if (typeof data?.is_new_user !== 'boolean') throw new Error('试用资格响应无效');
  return data.is_new_user;
}

/** 仅取消营销标记，不创建或修改福利领取记录。 */
export async function apiDismissTrialReminder({ signal } = {}) {
  const response = await authFetch(BASE + '/api/users/me/trial-reminder/dismiss', {
    method: 'POST', signal,
  });
  if (!response.ok) throw new Error('关闭提醒失败，请稍后重试');
  const data = await response.json();
  if (data?.is_new_user !== false) throw new Error('服务端未确认关闭提醒，请重试');
}
