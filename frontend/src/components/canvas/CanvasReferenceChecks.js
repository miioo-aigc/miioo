import { validateCanvasVideoMedia } from './CanvasVideoGeneration.js';
import { MAX_VIDEO_REFERENCE_PIXELS } from '../../utils/VideoReferencePixels.js';

export function checkCanvasReferences(references, nodeType, controls = {}) {
  const types = [];
  return references.map(reference => {
    const asset = reference.asset;
    if (!asset) return reference;
    types.push(asset.asset_type);
    if (reference.reason) return reference;
    let reason = '';
    if (nodeType === 'image' && types.length > controls.imageReferenceLimit) {
      reason = `当前模型最多支持${controls.imageReferenceLimit}张参考图`;
    } else if (nodeType === 'video') {
      const validation = validateCanvasVideoMedia(types, controls.videoCapabilities || {}, controls.model, controls.refMode);
      if (!validation.allowed) reason = validation.message;
      if (asset.asset_type === 'image' && asset.width * asset.height > MAX_VIDEO_REFERENCE_PIXELS) {
        reason = `参考图尺寸为 ${asset.width} × ${asset.height}，超过 3600 万像素，请缩小后重新添加`;
      }
    }
    return reason ? { ...reference, reason } : reference;
  });
}
