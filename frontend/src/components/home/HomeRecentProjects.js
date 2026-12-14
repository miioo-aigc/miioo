import { formatEastEightDateTime } from '../../utils/formatTime.js';
// Integration contract: supply official projectId, cover and name once files exist; null targets stay disabled.
export const HOME_OFFICIAL_EXAMPLES = [
  { id: 'official-canvas', kind: 'canvas', name: '官方示例画布', projectId: null, cover: null, official: true },
  { id: 'official-storyboard', kind: 'storyboard', name: '官方示例故事板', projectId: null, cover: null, official: true },
];
export function projectEditedTime(project) {
  const value = formatEastEightDateTime(project.last_edited_at ?? project.updated_at);
  return value === '未知' ? null : value;
}
export function selectHomeCards(projects, examples = HOME_OFFICIAL_EXAMPLES) {
  const unique = new Map();
  for (const project of projects) {
    if (project?.id == null || project.is_official || project.is_template) continue;
    unique.set(String(project.id), { ...project, kind: project.project_type === 'canvas' ? 'canvas' : 'storyboard', cover: project.cover ?? project.cover_url });
  }
  const sorted = [...unique.values()].sort((a, b) => (projectEditedTime(b) || '').localeCompare(projectEditedTime(a) || '') || String(a.id).localeCompare(String(b.id)));
  const compact = sorted.length > 2;
  return { compact, cards: compact ? sorted.slice(0, 3) : [...sorted, ...examples].slice(0, 2) };
}

/** Server-confirmed successful generation counts as editing even if project.updated_at is stale. */
export function mergeProjectActivity(projects, tasks) {
  const latest = new Map();
  for (const task of tasks) {
    if (task.project_id == null || !['completed', 'partial'].includes(task.status)) continue;
    if (task.status === 'partial' && !(Number(task.success_count) > 0)) continue;
    const time = formatEastEightDateTime(task.updated_at);
    if (time === '未知') continue;
    const id = String(task.project_id);
    if (!latest.has(id) || latest.get(id) < time) latest.set(id, time);
  }
  return projects.map(project => {
    const activity = latest.get(String(project.id));
    const edited = projectEditedTime(project);
    return activity && (!edited || activity > edited)
      ? { ...project, last_edited_at: activity } : project;
  });
}
