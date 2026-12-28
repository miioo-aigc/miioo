import { guardNode } from './GuardCanvasNode';
import AudioCanvasNode from './AudioCanvasNode';
import ImageCanvasNode from './ImageCanvasNode';
import TextCanvasNode from './TextCanvasNode';
import VideoCanvasNode from './VideoCanvasNode';
import ClipCanvasNode from './ClipCanvasNode';
import CanvasGroupNode from './CanvasGroupNode';

export const canvasNodeTypes = {
  canvasGroup: guardNode(CanvasGroupNode),
  text: guardNode(TextCanvasNode),
  image: guardNode(ImageCanvasNode),
  video: guardNode(VideoCanvasNode),
  clip: guardNode(ClipCanvasNode),
  audio: guardNode(AudioCanvasNode),
};
