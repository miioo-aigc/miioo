import { createElement, memo } from 'react';
import CanvasNodeBoundary from './CanvasNodeBoundary';
import AudioCanvasNode from './AudioCanvasNode';
import ImageCanvasNode from './ImageCanvasNode';
import TextCanvasNode from './TextCanvasNode';
import VideoCanvasNode from './VideoCanvasNode';
import ClipCanvasNode from './ClipCanvasNode';
import CanvasGroupNode from './CanvasGroupNode';

function guardNode(Node) {
  return memo(function GuardedNode(props) {
    return createElement(CanvasNodeBoundary, { key: props.id }, createElement(Node, props));
  });
}

export const canvasNodeTypes = {
  canvasGroup: guardNode(CanvasGroupNode),
  text: guardNode(TextCanvasNode),
  image: guardNode(ImageCanvasNode),
  video: guardNode(VideoCanvasNode),
  clip: guardNode(ClipCanvasNode),
  audio: guardNode(AudioCanvasNode),
};
