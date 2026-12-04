import { authFetch } from './request.js';
import { cached, invalidate } from '../utils/cache.js';
import { K, TTL, MEDIUM } from '../utils/cacheKeys.js';

const BASE = import.meta.env.VITE_API_BASE_URL;


function normalizeVisualStyleOption(option) {
  return {
    ...option,
    id: option.id ?? option.style_id ?? option.styleId ?? option.value,
    value: option.value ?? option.style_id ?? option.styleId ?? option.id,
    label: option.label ?? option.name ?? option.value ?? '',
    prompt: option.prompt ?? '',
    category: option.category ?? null,
    sort_order: option.sort_order ?? option.sortOrder ?? null,
    preview_key: option.preview_key ?? option.previewKey ?? null,
    is_builtin: option.is_builtin ?? option.isBuiltin ?? false,
    is_custom: option.is_custom ?? option.isCustom ?? false,
  };
}

export async function apiGetVisualStyleOptions() {

  return cached(
    K.visualStyles(),
    async () => {
      const res = await authFetch(`${BASE}/api/user-styles/options`, {
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await res.json();
      return (Array.isArray(data) ? data : data?.items ?? data?.options ?? []).map(normalizeVisualStyleOption);
    },
    { medium: MEDIUM.STATIC, ttl: TTL.STATIC },
  );
}

export async function apiCreateUserStyle({ name, prompt, color }) {

  const res = await authFetch(`${BASE}/api/user-styles`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, prompt, color }),
  });
  invalidate(K.visualStyles());
  return res.json();
}

export async function apiUpdateUserStyle(styleId, { name, prompt, color }) {

  const res = await authFetch(`${BASE}/api/user-styles/${styleId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, prompt, color }),
  });
  invalidate(K.visualStyles());
  return res.json();
}

export async function apiDeleteUserStyle(styleId) {

  await authFetch(`${BASE}/api/user-styles/${styleId}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
  });
  invalidate(K.visualStyles());
}
