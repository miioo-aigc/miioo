import { budgetedCompositionFetch, probeCompositionMedia } from '../../utils/CompositionMediaProbe';

/** 导出前串行核对原件；每次检查总读取量有上限，资源随Worker卸载回收。 */
self.onmessage = async ({ data }) => {
  const read = budgetedCompositionFetch();
  const measurements = [];
  for (const asset of data.assets || []) {
    try {
      const url = new URL(asset.url, data.baseUrl).href;
      measurements.push({ assetId: asset.assetId, ...await probeCompositionMedia(url, read) });
    }
    catch { measurements.push({ assetId: asset.assetId, unverified: true }); }
    // 只回传流起止，不回传地址/凭据或媒体字节。
    self.postMessage({ measurements: [...measurements] });
  }
  self.postMessage({ measurements, done: true });
};
