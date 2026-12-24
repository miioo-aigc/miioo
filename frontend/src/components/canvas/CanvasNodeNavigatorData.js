import { canvasSearchName } from './CanvasSearch.js';

function createNodeMatcher(query, type, includeGroupChildren = false) {
  const keyword = query.trim().toLowerCase();
  return (node) => (includeGroupChildren || type === 'all' || node.type === type)
    && canvasSearchName(node).toLowerCase().includes(keyword);
}

function countGroupNodes(group) {
  return group.childNodes.length
    + group.childGroups.reduce((count, childGroup) => count + countGroupNodes(childGroup), 0);
}

/**
 * 将真实 parentId 关系整理成侧拉窗需要的分组树。
 * 普通节点按父组归档；父节点缺失或不是分组的节点进入未分组区域。
 */
export function getCanvasNodeNavigator(nodes, query = '', type = 'all') {
  const matches = createNodeMatcher(query, type);
  const matchesGroupChild = createNodeMatcher(query, type, type === 'canvasGroup');
  const groupIds = new Set(nodes.filter((node) => node.type === 'canvasGroup').map((node) => node.id));
  const childrenByParent = new Map();

  nodes.forEach((node) => {
    if (!groupIds.has(node.parentId)) return;
    const children = childrenByParent.get(node.parentId) || [];
    children.push(node);
    childrenByParent.set(node.parentId, children);
  });

  const count = nodes.filter(matches).length;
  const searching = query.trim().length > 0;
  const initiallyCollapsed = new Set();
  const buildGroup = (group, ancestors = new Set(), insideMatch = false) => {
    if (ancestors.has(group.id)) return null;
    const matching = matches(group);
    const showAll = insideMatch || (searching && matching);
    if (showAll) initiallyCollapsed.add(group.id);
    const nextAncestors = new Set(ancestors).add(group.id);
    const directChildren = childrenByParent.get(group.id) || [];
    const childNodes = directChildren
      .filter((node) => node.type !== 'canvasGroup')
      .map((node) => ({ node, matching: matchesGroupChild(node) }))
      .filter((item) => showAll || item.matching);
    const childGroups = directChildren
      .filter((node) => node.type === 'canvasGroup')
      .map((node) => buildGroup(node, nextAncestors, showAll))
      .filter(Boolean);

    if (!insideMatch && !matching && !childNodes.length && !childGroups.length) return null;
    return {
      id: group.id,
      node: group,
      matching,
      childNodes,
      childGroups,
    };
  };

  const groups = nodes
    .filter((node) => node.type === 'canvasGroup' && !groupIds.has(node.parentId))
    .map((group) => buildGroup(group))
    .filter(Boolean);
  const ungrouped = nodes
    .filter((node) => node.type !== 'canvasGroup' && !(node.parentId && groupIds.has(node.parentId)) && matches(node))
    .map((node) => ({ node, matching: true }));
  const nodeCount = groups.reduce((count, group) => count + countGroupNodes(group), 0) + ungrouped.length;
  const totalNodeCount = nodes.filter((node) => node.type !== 'canvasGroup').length;

  return {
    groups,
    initiallyCollapsed,
    ungrouped,
    count,
    nodeCount,
    totalNodeCount,
    total: nodes.length,
  };
}
