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
  // Only edited personal copies should carry the stable source example key.
  const used = new Set(sorted.map(p => p.sourceExampleId ?? p.source_example_id));
  const cards = sorted.slice(0, 3);
  const limit = cards.length ? 3 : 2;
  for (const example of examples) {
    if (cards.length === limit) break;
    if (!used.has(example.id)) cards.push(example);
  }
  return { compact: cards.length === 3, cards };
}
