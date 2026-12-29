import { useState, useMemo, useCallback } from 'react';
import { createShareQueue, resizeSharedNode } from './ShareMediaQueue';
import { ReactFlow, PanOnScrollMode, useViewport } from '@xyflow/react';
import CanvasGridBackground from './CanvasGridBackground';
import SharedCanvasNode from './SharedCanvasNode';
import { guardNode } from './GuardCanvasNode';
import CanvasGroupNode from './CanvasGroupNode';
import { getSharedCanvasPresentation, updateSharedMeasurements } from './SharedCanvasGroups';

function SharedGroupNode(props) {
  const { zoom } = useViewport();
  return <CanvasGroupNode {...props} data={{ ...props.data, viewportZoom: zoom, readOnly: true }} />;
}
const nodeTypes = { shared: guardNode(SharedCanvasNode), canvasGroup: guardNode(SharedGroupNode) };

export default function SharedCanvasGraph({ graph }) {
  const [browsing, setBrowsing] = useState({ graph, toggled: [] });
  const toggled = browsing.graph === graph ? browsing.toggled : undefined;
  const [measurements, setMeasurements] = useState(null);
  const onNodesChange = useCallback(changes => {
    setMeasurements(previous => {
      const current = previous?.graph === graph ? previous.sizes : new Map();
      const sizes = updateSharedMeasurements(current, changes);
      return sizes === current ? previous : { graph, sizes };
    });
  }, [graph]);
  const queue = useMemo(() => createShareQueue(), [graph]);
  const [layout, setLayout] = useState(null);
  const base = useMemo(() => {
    const initial = { ...graph };
    initial.nodes = graph.nodes.map(node => {
    if (node.type !== 'shared' || !['image', 'video'].includes(node.data.mediaType)) return node;
    const measure = (width, height) => setLayout(previous => {
      const current = previous?.graph === graph ? previous.nodes : initial.nodes;
      const nodes = resizeSharedNode(current, node.id, width, height);
      return nodes === current ? previous : { graph, nodes };
    });
    return { ...node, data: { ...node.data, queue, measure } };
    });
    return initial;
  }, [graph, queue]);
  const presentation = useMemo(() => getSharedCanvasPresentation(
    layout?.graph === graph ? { ...base, nodes: layout.nodes } : base, toggled,
    measurements?.graph === graph ? measurements.sizes : undefined,
  ), [graph, base, layout, toggled, measurements]);
  return <ReactFlow nodes={presentation.nodes} edges={presentation.edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange}
    nodesDraggable={false} nodesConnectable={false} nodesFocusable={false} edgesFocusable={false}
    elementsSelectable={false} deleteKeyCode={null} selectionKeyCode={null} multiSelectionKeyCode={null}
    onNodeDoubleClick={(event, node) => {
      if (node.type !== 'canvasGroup' || event.target.closest('.react-flow__node')?.dataset.id !== node.id) return;
      event.stopPropagation();
      setBrowsing((current) => {
        const ids = current.graph === graph ? current.toggled : [];
        return { graph, toggled: ids.includes(node.id) ? ids.filter((id) => id !== node.id) : [...ids, node.id] };
      });
    }}
    panOnDrag panOnScroll panOnScrollMode={PanOnScrollMode.Free} panOnScrollSpeed={0.5}
    zoomOnDoubleClick={false} zoomOnPinch proOptions={{ hideAttribution: true }}
    fitView fitViewOptions={{ padding: 0.2, maxZoom: 1 }} minZoom={0.01} maxZoom={4} colorMode="dark" className="bg-[#121212]">
    <CanvasGridBackground />
  </ReactFlow>;
}
