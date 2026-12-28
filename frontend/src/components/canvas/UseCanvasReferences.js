/** 参考图草稿动作；临时地址由画布历史持有，撤销删除后仍可预览。 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCanvasNewConnectionError } from './CanvasNewConnection';
import { appendCanvasNode } from './canvasNodeUtils';
import { canLinkClip, linkClip } from './ClipProject';
import { CANVAS_CARD_PULSE_DURATION, getCanvasPulseTiming } from './CanvasPulseMotion';
import { showGlobalToast } from '../../stores/toastStore';
import { getCanvasReferenceEdges, removeCanvasReference } from './CanvasReferences';
import { createEdgeGraph, createEdgeDisplay } from './CanvasEdgeDisplay';
import { getActiveAdjacentEdgeIds } from './CanvasEdgeHighlight';
import { getCanvasPromptReferences } from './CanvasPromptReferences';
import { connectTextToAudio, disconnectTextAudio, getTextAudioEdges, isTextAudioConnection } from './CanvasTextAudio';
import { getCanvasMediaFileType } from './CanvasLocalMedia';
import { connectCanvasText, disconnectCanvasText, getCanvasTextEdges, isCanvasTextConnection } from './CanvasTextGeneration';
import { canConnectCanvasImage, connectCanvasImage, disconnectCanvasImage, getCanvasImageEdges, isCanvasImageConnection } from './CanvasImageGeneration';
import { canConnectCanvasVideo, connectCanvasVideo, disconnectCanvasVideo, getCanvasVideoEdges, isCanvasVideoConnection } from './CanvasVideoGeneration';

export function useCanvasReferences(nodes, setNodes, openPicker, uploadFilesRef) {
  const [pulses, setPulses] = useState([]);
  const pendingNewConnections = useRef([]);
  useEffect(() => {
    const messages = [];
    pendingNewConnections.current = pendingNewConnections.current.filter((connection) => {
      const message = getCanvasNewConnectionError(nodes, connection);
      if (message === null) return true;
      if (message) messages.push(message);
      return false;
    });
    if (messages.length) showGlobalToast('warning', `连线已保留：${[...new Set(messages)].join('；')}`);
  }, [nodes]);
  useEffect(() => {
    const timers = pulses.map((pulse) => {
      const expiresAt = pulse.startedAt === null ? pulse.createdAt + 5000 : pulse.startedAt + pulse.edgeDuration + CANVAS_CARD_PULSE_DURATION + 350;
      return setTimeout(() => setPulses((current) => current.filter((item) => item.id !== pulse.id)), Math.max(0, expiresAt - performance.now()));
    });
    return () => timers.forEach(clearTimeout);
  }, [pulses]);
  const onPulseMeasure = useCallback((pulseId, pathLength, kind) => {
    if (!Number.isFinite(pathLength) || pathLength <= 0) return;
    const startedAt = performance.now();
    setPulses((current) => {
      const index = current.findIndex((pulse) => pulse.id === pulseId);
      if (index < 0) return current;
      const pulse = current[index];
      const field = kind === 'card' ? 'cardLength' : 'edgeLength';
      if (pulse[field] === pathLength) return current;
      const measured = { ...pulse, [field]: pathLength };
      const timing = getCanvasPulseTiming(measured.edgeLength, measured.cardLength);
      const next = current.slice();
      next[index] = timing ? { ...measured, ...timing, startedAt: pulse.startedAt ?? startedAt } : measured;
      return next;
    });
  }, []);
  const [hoveredEdgeId, setHoveredEdgeId] = useState(null);
  const addReference = useCallback(async (nodeId, source, mode, file) => {
    const nodeType = nodes.find((node) => node.id === nodeId)?.type;
    if (!['image', 'video'].includes(nodeType)) return;
    if (source === 'library') { openPicker({ nodeId, nodeType, purpose: 'reference', mode }); return; }
    if (!file) return;
    const files = Array.isArray(file) ? file : [file];
    if (files.some((item) => !getCanvasMediaFileType(item, nodeType))) return;
    await uploadFilesRef.current?.(files, { nodeId, purpose: 'reference', mode });
  }, [nodes, openPicker, uploadFilesRef]);
  const removeReference = useCallback((nodeId, sourceId) => {
    setNodes((current) => disconnectCanvasText(disconnectCanvasVideo(disconnectCanvasImage(removeCanvasReference(current, nodeId, sourceId), nodeId, sourceId), nodeId, sourceId), nodeId, sourceId));
  }, [setNodes]);
  const connectNodes = useCallback((current, connection, options) => {
    if (canLinkClip(current, connection)) return linkClip(current, connection);
    if (isCanvasVideoConnection(current, connection)) {
      const target = current.find((node) => node.id === connection.target);
      return connectCanvasVideo(current, connection, target?.data?.videoCapabilities, options);
    }
    if (isCanvasImageConnection(current, connection)) return connectCanvasImage(current, connection, undefined, options);
    return isCanvasTextConnection(current, connection)
      ? connectCanvasText(current, connection)
      : connectTextToAudio(current, connection);
  }, []);
  const isConnectionValid = useCallback((connection, currentNodes = nodes) => {
    if (canLinkClip(currentNodes, connection)) return true;
    if (isCanvasVideoConnection(currentNodes, connection)) {
      const target = currentNodes.find((node) => node.id === connection.target);
      return canConnectCanvasVideo(currentNodes, connection, target?.data?.videoCapabilities);
    }
    if (isCanvasImageConnection(currentNodes, connection)) return canConnectCanvasImage(currentNodes, connection);
    return isTextAudioConnection(currentNodes, connection) || isCanvasTextConnection(currentNodes, connection);
  }, [nodes]);
  const removeEdges = useCallback((edgeIds) => {
    const removed = new Set(edgeIds);
    if (!removed.size) return;
    setNodes((current) => getCanvasTextEdges(current).reduce((next, edge) => removed.has(edge.id) ? disconnectCanvasText(next, edge.target, edge.source) : next, current));
    setNodes((current) => getCanvasImageEdges(current).reduce((next, edge) => removed.has(edge.id) ? disconnectCanvasImage(next, edge.target, edge.source) : next, current));
    setNodes((current) => getCanvasVideoEdges(current).reduce((next, edge) => removed.has(edge.id) ? disconnectCanvasVideo(next, edge.target, edge.source) : next, current));
    setNodes((current) => getCanvasReferenceEdges(current).reduce((next, edge) => removed.has(edge.id) ? removeCanvasReference(next, edge.target, edge.source) : next, current));
    setNodes((current) => getTextAudioEdges(current).reduce((next, edge) => removed.has(edge.id) ? disconnectTextAudio(next, edge.target, edge.source) : next, current));
  }, [setNodes]);
  const selectGraph = useMemo(() => createEdgeGraph(items => {
    const targets = new Map(items.map(node => [node.id, node]));
    return [
      ...getCanvasReferenceEdges(items).filter(edge => {
        const target = targets.get(edge.target);
        return target?.type !== 'video' && !target?.data.imageSourceIds?.includes(edge.source);
      }),
      ...getTextAudioEdges(items), ...getCanvasTextEdges(items), ...getCanvasImageEdges(items), ...getCanvasVideoEdges(items),
    ];
  }), []);
  const graphEdges = useMemo(() => selectGraph(nodes), [selectGraph, nodes]);
  const activeAdjacentEdgeIds = useMemo(() => getActiveAdjacentEdgeIds(nodes, graphEdges), [nodes, graphEdges]);
  const display = useMemo(() => createEdgeDisplay(onPulseMeasure, setHoveredEdgeId, id => removeEdges([id])), [onPulseMeasure, removeEdges]);
  const edges = useMemo(() => display(graphEdges, activeAdjacentEdgeIds, hoveredEdgeId, pulses),
    [display, graphEdges, activeAdjacentEdgeIds, hoveredEdgeId, pulses]);
  return {
    nodes: useMemo(() => nodes.map((node) => ({ ...node, data: {
      ...node.data, onPulseMeasure,
      connectionPulses: pulses.filter((pulse) => pulse.target === node.id && graphEdges.some((edge) => edge.source === pulse.source && edge.target === pulse.target)),
      references: getCanvasPromptReferences(nodes, node.id),
      onAddReference: addReference, onRemoveReference: removeReference,
    } })), [nodes, onPulseMeasure, pulses, graphEdges, addReference, removeReference]),
    edges,
    isValidConnection: isConnectionValid,
    connectNodes,
    onConnect: (connection, addedNode = null, parentId) => {
      if (addedNode) pendingNewConnections.current.push(connection);
      const candidates = addedNode ? appendCanvasNode(nodes, addedNode, parentId) : nodes;
      const exists = graphEdges.some((edge) => edge.source === connection.source && edge.target === connection.target);
      if (!exists && (isConnectionValid(connection, candidates) || (addedNode && (
        isCanvasImageConnection(candidates, connection) || isCanvasVideoConnection(candidates, connection)
      )))) {
        const pulse = { id: crypto.randomUUID(), source: connection.source, target: connection.target, createdAt: performance.now(), startedAt: null, edgeDuration: null };
        setPulses((current) => [...current.slice(-2), pulse]);
      }
      setNodes((current) => connectNodes(addedNode ? appendCanvasNode(current, addedNode, parentId) : current, connection, { retainInvalid: Boolean(addedNode) }));
    },
    onEdgesChange: (changes) => {
      removeEdges(changes.filter((change) => change.type === 'remove').map((change) => change.id));
    },
  };
}
