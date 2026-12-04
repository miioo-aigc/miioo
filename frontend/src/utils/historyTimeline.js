const SHANGHAI_TIME_ZONE = 'Asia/Shanghai';
const UNKNOWN_DATE_LABEL = '完成时间未知';

const shanghaiDateFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: SHANGHAI_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function parseCompletedAt(value) {
  if (value == null || value === '') return null;

  if (typeof value === 'number') {
    if (!Number.isFinite(value) || value <= 0) return null;
    const milliseconds = value < 1e12 ? value * 1000 : value;
    return Number.isFinite(new Date(milliseconds).getTime()) ? milliseconds : null;
  }

  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;
  if (/^\d+(?:\.\d+)?$/.test(text)) return parseCompletedAt(Number(text));

  let normalized = text.replace(' ', 'T');
  if (/^\d{4}-\d{2}-\d{2}$/.test(normalized)) normalized += 'T00:00:00+08:00';
  else if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(normalized)) normalized += '+08:00';

  const timestamp = Date.parse(normalized);
  return Number.isFinite(timestamp) ? timestamp : null;
}

function formatShanghaiDate(timestamp) {
  const parts = Object.fromEntries(
    shanghaiDateFormatter
      .formatToParts(new Date(timestamp))
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/**
 * 生成历史按完成时间倒序，并按上海时区的自然日分组。
 * 后端游标分页追加后仍调用同一函数，避免同一天出现多个日期标题。
 */
export function groupHistoryItemsByCompletedDate(items = []) {
  return groupAssetsByDate(items, 'completed_at', UNKNOWN_DATE_LABEL);
}

/** 按指定时间字段倒序排列，以上海自然日合并分页后的资产。 */
export function groupAssetsByDate(items = [], field = 'deleted_at', unknownLabel = '移入时间未知') {
  const sortedItems = items
    .map((item, index) => ({
      item,
      index,
      timestamp: parseCompletedAt(item?.[field]),
    }))
    .sort((left, right) => {
      if (left.timestamp == null && right.timestamp == null) return left.index - right.index;
      if (left.timestamp == null) return 1;
      if (right.timestamp == null) return -1;
      if (left.timestamp !== right.timestamp) return right.timestamp - left.timestamp;
      return left.index - right.index;
    });

  const groups = new Map();
  for (const { item, timestamp } of sortedItems) {
    const date = timestamp == null ? unknownLabel : formatShanghaiDate(timestamp);
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(item);
  }

  return [...groups].map(([date, groupedItems]) => ({ date, items: groupedItems }));
}
