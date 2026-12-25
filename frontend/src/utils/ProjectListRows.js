import { formatEastEightDateTime } from './formatTime.js';

function editTime(project) {
  for (const value of [project.lastActivityAt, project.last_edited_at, project.lastEditedAt, project.updated_at,
    project.updatedAt, project.created_at, project.createdAt, project.date]) {
    if (value == null || value === '') continue;
    const time = formatEastEightDateTime(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00+08:00` : value);
    if (time !== '未知') {
      // 列表接口返回毫秒级 UTC 时间，展示到分钟，排序保留完整精度。
      const milliseconds = typeof value === 'string' && value === project.lastActivityAt
        ? new Date(value).getUTCMilliseconds() : 0;
      return { time, milliseconds: milliseconds || 0 };
    }
  }
  return { time: '', milliseconds: 0 };
}

export function projectListRows(projects, searchValue = '') {
  const query = searchValue.toLowerCase();
  return projects.filter(project => project.name.toLowerCase().includes(query))
    .map(project => {
      const { time, milliseconds } = editTime(project);
      return { project, time, milliseconds, timeLabel: project.official ? '官方示例' : time.slice(0, 16) || '未知' };
    })
    .sort((a, b) => b.time.localeCompare(a.time) || b.milliseconds - a.milliseconds);
}
