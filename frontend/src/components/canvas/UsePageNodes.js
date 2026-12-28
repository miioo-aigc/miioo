import { useLayoutEffect, useState } from 'react';
import { preparePageNodes } from './CanvasNodeReuse';

function createPageSelector() {
  const cache = { current: null };
  return (nodes, state, actions, assemble) => {
    const batch = preparePageNodes(cache.current, nodes, state, actions, assemble);
    return { nodes: batch.nodes, commit: () => batch.commit(cache) };
  };
}

export function usePageNodes(nodes, state, actions, assemble) {
  const [select] = useState(createPageSelector);
  const batch = select(nodes, state, actions, assemble);
  useLayoutEffect(batch.commit);
  return batch.nodes;
}
