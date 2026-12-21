import ImageCropModal from '../ImageCropModal';
import ImageFlipModal from './ImageFlipModal';
import MultiAngleModal from './MultiAngleModal';
import InpaintModal from './InpaintModal';
import UpscaleModal from './UpscaleModal';
import OutpaintModal from './OutpaintModal';

export default function LocalImageEditor({ mode, card: source, onClose, onSave, onComplete = onClose }) {
  // 画布像素和扩图尺寸必须来自带方向信息的原图，详情可继续显示预览图。
  const card = onSave?.workbench && source.originalUrl ? { ...source, imageUrl: source.originalUrl } : source;
  if (mode === '裁剪' || mode === '翻转') {
    const Editor = mode === '裁剪' ? ImageCropModal : ImageFlipModal;
    return <Editor imageUrl={card.imageUrl} sourceAsset={card} onSave={onSave} onComplete={onComplete} onClose={onClose} />;
  }
  if (mode === '多机位') return <MultiAngleModal card={card} onSave={onSave} onClose={onClose} onComplete={onComplete} />;
  if (mode === '局部重绘' || mode === '消除笔') return <InpaintModal card={card} mode={mode === '消除笔' ? 'eraser' : 'inpaint'} onClose={onClose} onSave={onSave} onComplete={onComplete} />;
  if (mode === '智能超清') return <UpscaleModal card={card} onSave={onSave} onComplete={onComplete} onClose={onClose} />;
  if (mode === '扩图') return <OutpaintModal card={card} onClose={onClose} onSave={onSave} onComplete={onComplete} />;
  return null;
}
