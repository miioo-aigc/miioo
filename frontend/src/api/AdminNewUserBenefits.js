import { authFetch } from './request';
const BASE = import.meta.env.VITE_API_BASE_URL;
async function read(response, { notFoundMessage = '账号已不存在，请重新查询' } = {}) {
  if (!response.ok) {
    const messages = { 403: '仅超级管理员可以处理新用户福利', 404: notFoundMessage, 409: '账号状态已变化，请重新查询核对' };
    throw new Error(messages[response.status] || '福利服务暂时不可用，请重新查询状态');
  }
  const data = await response.json();
  if (data?.user_id == null || typeof data.phone !== 'string' || typeof data.is_new_user !== 'boolean'
    || !(data.claimed_at === null || typeof data.claimed_at === 'string')) throw new Error('福利账号响应格式不正确');
  return data;
}
export async function apiFindBenefitAccount(phone, { signal } = {}) {
  return read(
    await authFetch(BASE + '/api/admin/new-user-benefits/lookup?' + new URLSearchParams({ phone }), { signal, cache: 'no-store' }),
    { notFoundMessage: '手机号暂未注册' },
  );
}
export async function apiClaimNewUserBenefit(account, requestId, { signal } = {}) {
  return read(await authFetch(BASE + '/api/admin/new-user-benefits/' + encodeURIComponent(account.user_id) + '/claim', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestId },
    body: JSON.stringify({ expected_phone: account.phone }),
  }));
}
