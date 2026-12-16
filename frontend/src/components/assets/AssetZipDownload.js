import { startGlobalDownloadToast, hideGlobalDownloadToast } from '../../stores/toastStore';
import { downloadResolvedAsset } from '../../api/assetDownload';
import { downloadBlob } from '../../utils/downloadBlob';
import { buildAssetZip } from '../../utils/AssetManifestZip.js';

export async function createAssetZipDownload(api, resources, ticket) {
  const id = startGlobalDownloadToast('正在打包···');
  const { signal } = ticket;
  try {
    const manifest = await api.downloads.manifest(resources, { signal });
    const blob = await buildAssetZip(manifest, async (file, index) => {
      startGlobalDownloadToast('正在下载 ' + (index + 1) + '/' + manifest.files.length, { id });
      let first = true;
      let content;
      await downloadResolvedAsset(async () => {
        if (first) { first = false; return file; }
        const fresh = await api.downloads.resolve(file.source, { signal });
        if (fresh.assetId !== file.assetId) throw new Error('下载来源已变更，请重新下载');
        return fresh;
      }, { signal, save: value => { content = value; } });
      return content;
    }, signal);
    if (ticket.isCurrent()) downloadBlob(blob, '资产下载.zip');
  } finally { hideGlobalDownloadToast(id); }
}
