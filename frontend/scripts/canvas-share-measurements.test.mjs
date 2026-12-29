import test from 'node:test';
import assert from 'node:assert/strict';
import { adoptUserNodes, nodeHasDimensions } from '@xyflow/system';
import { getSharedCanvasPresentation, updateSharedMeasurements } from '../src/components/canvas/SharedCanvasGroups.js';
import { resizeSharedNode } from '../src/components/canvas/ShareMediaQueue.js';

test('分批加载视频后，画布仍保留组、文字、早期图片的尺寸和连线端点', () => {
  const graph = { nodes: ['group', 'text', 'image', 'video', 'video'].map((mediaType, i) => ({
    id: String(i), type: i ? 'shared' : 'canvasGroup', parentId: i ? '0' : undefined,
    position: { x: 0, y: i * 300 }, data: { mediaType, mediaSize: { width: 240, height: 240 } },
  })), edges: [{ id: 'edge', source: '1', target: '2' }] };
  const lookup = new Map(), parents = new Map();
  adoptUserNodes(getSharedCanvasPresentation(graph).nodes, lookup, parents);
  const handles = { source: [], target: [] };
  for (const node of lookup.values()) node.internals.handleBounds = handles;
  const changes = graph.nodes.map(({ id }) => ({ id, type: 'dimensions', dimensions: { width: 240, height: 264 } }));
  const sizes = updateSharedMeasurements(new Map(), changes);
  assert.equal(updateSharedMeasurements(sizes, changes), sizes);
  for (const id of ['3', '4']) {
    graph.nodes = resizeSharedNode(graph.nodes, id, 1920, 1080);
    const view = getSharedCanvasPresentation(graph, [], sizes);
    adoptUserNodes(view.nodes, lookup, parents);
    assert.equal(lookup.size, 5);
    for (const node of lookup.values()) {
      assert.ok(nodeHasDimensions(node));
      assert.equal(node.internals.handleBounds, handles);
    }
  }
});
