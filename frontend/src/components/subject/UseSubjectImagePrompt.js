import { useEffect, useState } from 'react';
import { apiGetAssetDetail } from '../../api/assets';
import { getSubjectImagePromptAssetId, readSubjectImagePrompt } from './SubjectImagePrompt';

/** 导入图回查源资产，避免候选图接口中的主体默认提示词污染详情；迟到响应不串图。 */
export default function useSubjectImagePrompt(image, open) {
  const assetId = getSubjectImagePromptAssetId(image);
  const [resolved, setResolved] = useState(null);
  useEffect(() => {
    if (!open || !assetId) return undefined;
    let current = true;
    apiGetAssetDetail(assetId).then(asset => {
      if (current) setResolved({ assetId, prompt: readSubjectImagePrompt(asset) });
    }).catch(() => {
      if (current) setResolved({ assetId, prompt: '' });
    });
    return () => { current = false; };
  }, [assetId, open]);
  return assetId ? (resolved?.assetId === assetId ? resolved.prompt : '') : readSubjectImagePrompt(image);
}
