import { requestJson } from './request.js';

export function normalizeAnnouncement(item) {
  if (!item?.id) return null;
  return {
    id: String(item.id), title: item.title || '', content: item.body ?? item.content ?? '',
    announcementType: item.announcement_type || 'all',
    popupEnabled: item.popup_enabled !== false, isActive: item.is_active !== false,
    publishedAt: item.publishedAt ?? item.published_at ?? null, createdAt: item.created_at || null,
    updatedAt: item.updated_at || null, isRead: Boolean(item.isRead ?? item.is_read),
    kind: 'announcement', unread: !(item.isRead ?? item.is_read), created_at: item.publishedAt ?? item.published_at ?? '',
  };
}

export async function apiGetUserAnnouncements({ page = 1, pageSize = 10, signal } = {}) {
  const data = await requestJson('/api/v1/announcements?' + new URLSearchParams({ page, pageSize }), { signal });
  if (!Array.isArray(data?.items)) throw new Error('公告列表响应异常');
  return { list: data.items.map(normalizeAnnouncement).filter(Boolean), page: data.page, pageSize: data.pageSize, hasMore: data.hasMore };
}

export async function apiGetLatestAnnouncementPopup({ signal } = {}) {
  const data = await requestJson('/api/v1/announcements/latest-popup', { signal });
  return normalizeAnnouncement(data.announcement);
}

export function apiMarkAnnouncementRead(id) {
  return requestJson('/api/v1/announcements/' + encodeURIComponent(id) + '/read', { method: 'POST', body: {} });
}
