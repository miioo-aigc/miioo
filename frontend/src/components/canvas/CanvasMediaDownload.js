import { apiResolveMediaAssets } from '../../api/MediaAssets';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { downloadUrlWithFeedback, startDownloadFeedback } from '../../utils/downloadFeedback';
import { normalizeImageUrl } from '../../utils/imageUrl';

export async function downloadCanvasMedia(canvasId, asset, filename) {
  const materialId = asset.liveMaterialAssetId;
  const assetId = asset.asset_id || asset.assetId;
  if (!canvasId || (!materialId && !assetId)) {
    const url = asset.originalUrl || asset.original_url || asset.download_url || asset.downloadUrl || asset.url;
    return downloadUrlWithFeedback(url, filename, { fallbackToAnchor: false });
  }

  const feedback = startDownloadFeedback();
  try {
    await downloadResolvedAsset(async () => {
      const result = await apiResolveMediaAssets(materialId
        ? { canvasId, assetIds: [], materialIds: [materialId] }
        : { canvasId, assetIds: [assetId] });
      const item = materialId
        ? result.materials?.find(entry => entry.materialId === materialId)
        : result.assets?.find(entry => entry.assetId === assetId);
      // 续签失败时不能回退到节点缓存或缩略图。
      const url = item?.available === true && (item.downloadUrl || item.originalUrl);
      if (!url) throw new Error('原文件不可用或无下载权限');
      return { downloadUrl: normalizeImageUrl(url) };
    }, { filename });
    await feedback.complete();
    return true;
  } catch (error) {
    await feedback.fail(error?.name === 'AbortError' ? '下载已取消' : '下载失败，请确认素材可用且有下载权限后重试');
    return false;
  }
}
