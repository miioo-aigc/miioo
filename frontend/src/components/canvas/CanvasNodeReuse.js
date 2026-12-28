function sameFields(a, b, compare = Object.is) {
  if (a === b) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    if (!Object.hasOwn(b, key) || !compare(a[key], b[key], key)) return false;
  }
  return true;
}

const isAction = (key, value) => /^on[A-Z]/.test(key) && typeof value === 'function';
const simpleFields = new Set(['position', 'style', 'measured', 'resultMediaRevisions']);

function sameValue(a, b, key) {
  if (Object.is(a, b)) return true;
  if (simpleFields.has(key)) return sameFields(a, b);
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((item, i) => Object.is(item, b[i]));
  }
  return false;
}

function sameData(a, b, key) {
  return sameValue(a, b, key) || (isAction(key, a) && isAction(key, b));
}

function sameNode(a, b, key) {
  return key === 'data' ? sameFields(a, b, sameData) : sameValue(a, b, key);
}

// 只在提交阶段切换回调，放弃的渲染不能改变当前画布的操作。
export function prepareCanvasNodes(previous, input) {
  if (previous?.input === input) return { nodes: previous.nodes, commit() {} };
  const entries = new Map();
  let unchanged = previous?.nodes.length === input.length;
  const nodes = input.map((source, index) => {
    const old = previous?.entries.get(source.id);
    if (old && sameFields(old.node, source, sameNode)) {
      entries.set(source.id, old);
      if (previous.nodes[index] !== old.node) unchanged = false;
      return old.node;
    }
    unchanged = false;
    const data = { ...source.data };
    const entry = { node: { ...source, data }, actions: source.data };
    for (const key of Object.keys(data)) {
      if (isAction(key, data[key])) data[key] = (...args) => entry.actions[key](...args);
    }
    entries.set(source.id, entry);
    return entry.node;
  });
  const result = unchanged ? previous.nodes : nodes;
  return {
    nodes: result,
    commit(cache) {
      for (const source of input) entries.get(source.id).actions = source.data;
    cache.current = { entries, nodes: result, input };
    },
  };
}

// 每次提交只切换一份操作表，放弃渲染时不改写已展示节点的回调。
export function preparePageNodes(previous, nodes, state, actions, assemble) {
  const prior = previous?.canvasId === state.canvasId && previous?.example === state.example ? previous : null;
  const handlers = prior?.handlers ?? { current: actions };
  const sameLength = prior?.nodes.length === nodes.length;
  let result = sameLength ? prior.nodes : new Array(nodes.length);
  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    const { id, type } = node;
    const old = prior?.nodes[i]?.data;
    const target = id === state.connectionTargetId;
    const connecting = id === state.connectingNodeId ? state.connectingHandleType : id === state.upstreamId ? 'target' : '';
    if (old && prior.input[i] === node && old.viewportZoom === state.viewportZoom &&
        old.moreOpen === (state.menuId === id) && old.upstreamProtected === state.protectedIds.has(id) &&
        old.upstreamUpdated === state.upstreamUpdatedIds.has(id) && old.upstreamUpdateKey === state.upstreamUpdateKeys.get(id) &&
        old.resultHintCount === state.resultHintCounts[id] && sameValue(old.resultMediaRevisions, state.resultMediaRevisions[id] || emptyVersions, 'resultMediaRevisions') &&
        old.connectionTarget === target && old.connectionTargetStatus === (target ? state.connectionTargetStatus : '') &&
        old.connectingType === connecting && (type !== 'video' || (old.refreshVideoSource === state.refreshVideoSource &&
          (state.example || sameValue(old.videoTasks, state.tasksByNode.get(id) || emptyJobs))))) {
      if (!sameLength) result[i] = prior.nodes[i];
      continue;
    }
    if (result === prior?.nodes) result = result.slice();
    result[i] = assemble(node, handlers);
  }
  return { nodes: result, commit(cache) {
    handlers.current = actions;
    cache.current = { canvasId: state.canvasId, example: state.example, input: nodes, nodes: result, handlers };
  } };
}
const emptyJobs = Object.freeze([]);
const emptyVersions = Object.freeze({});
