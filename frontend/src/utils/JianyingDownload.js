import { downloadBlob } from './downloadBlob.js';
import { readStoredZip } from './StoredZip.js';

const invalid = () => { throw new Error('剪映工程包不完整或格式异常，请重新下载'); };
const suffix = '_剪映工程包.zip';
export const jianyingDownloadHint = '下载后双击 .jypack 导入，再从剪映「本地草稿」打开';

// 仅取出本次导出的原生包。通过 Blob 切片复用原件，避免把整包再次解压和编码。
export function jianyingSaver(signal) {
  return async (blob, filename) => {
    if (!filename?.endsWith(suffix) || blob.size > 128 * 1024 * 1024) invalid();
    const name = filename.slice(0, -suffix.length);
    if (!name || /[\\/:*?"<>|\p{Cc}]/u.test(name)) invalid();
    const root = filename.slice(0, -4) + '/';
    const native = name + '.jypack';
    const entries = new Set([native, '字幕.srt', '分镜清单.csv', '导入说明.txt']);
    const files = await readStoredZip(blob, {
      signal, invalid,
      accept: path => path.startsWith(root) && entries.has(path.slice(root.length)),
    });
    const draft = files.get(root + native);
    if (!draft || draft.size < 22) invalid();
    const header = new DataView(await draft.slice(0, 4).arrayBuffer());
    const tail = new DataView(await draft.slice(-22).arrayBuffer());
    if (header.getUint32(0, true) !== 0x04034b50 || tail.getUint32(0, true) !== 0x06054b50) invalid();
    signal?.throwIfAborted();
    await downloadBlob(draft, native);
  };
}
