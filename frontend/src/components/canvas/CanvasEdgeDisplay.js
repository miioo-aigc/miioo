// 不依赖节点坐标、测量值和选择；业务数据变动保守重算，避免遗漏模型限制。
export function createEdgeGraph(build) {
  let inputs = [], edges = [];
  return nodes => {
    if (inputs.length === nodes.length && nodes.every(({ id, type, data }, i) =>
      inputs[i].id === id && inputs[i].type === type && inputs[i].data === data)) return edges;
    const next = build(nodes);
    inputs = nodes.map(({ id, type, data }) => ({ id, type, data }));
    edges = next;
    return edges;
  };
}

const empty = Object.freeze([]);
function sameFields(a, b, edge = false) {
  if (a === b) return true;
  if (!a || !b) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) &&
    (a[key] === b[key] || (edge && (key === 'style' || key === 'data') && sameFields(a[key], b[key]))));
}

export function createEdgeDisplay(onPulseMeasure, onHover, onDelete) {
  let previous = [], result = [], lastPulses;
  const bySource = new Map();
  return (edges, active, hover, pulses) => {
    if (lastPulses !== pulses) {
      bySource.clear();
      for (const pulse of pulses) {
        if (!bySource.has(pulse.source)) bySource.set(pulse.source, new Map());
        const targets = bySource.get(pulse.source);
        if (!targets.has(pulse.target)) targets.set(pulse.target, []);
        targets.get(pulse.target).push(pulse);
      }
      lastPulses = pulses;
    }
    let next = result.length === edges.length ? result : result.slice(0, edges.length);
    const positions = edges !== previous ? new Map(previous.map((edge, i) => [edge.id, i])) : null;
    for (let i = 0; i < edges.length; i++) {
      const edge = edges[i];
      const highlighted = hover === edge.id || active.has(edge.id);
      const matches = bySource.get(edge.source)?.get(edge.target) ?? empty;
      const index = positions ? positions.get(edge.id) : i;
      const old = result[index]?.data;
      const reuse = old && sameFields(previous[index], edge, true) && old.highlighted === highlighted &&
        (old.pulses === matches || (old.pulses.length === matches.length && matches.every((p, j) => p === old.pulses[j])));
      if (reuse && index === i) continue;
      if (next === result) next = result.slice();
      next[i] = reuse ? result[index] : { ...edge, type: 'canvasConnection', data: {
        ...edge.data, pulses: matches, highlighted, onPulseMeasure, onHover, onDelete,
      } };
    }
    previous = edges;
    result = next;
    return next;
  };
}
