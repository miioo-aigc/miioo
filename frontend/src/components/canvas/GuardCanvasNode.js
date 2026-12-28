import { createElement, memo } from 'react';
import CanvasNodeBoundary from './CanvasNodeBoundary';

export function guardNode(Node) {
  return memo(function GuardedNode(props) {
    return createElement(CanvasNodeBoundary, { key: props.id }, createElement(Node, props));
  });
}
