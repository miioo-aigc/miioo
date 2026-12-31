import { readStoredZip } from '../../utils/StoredZip.js';
import { Zip, ZipPassThrough } from 'fflate';

// 媒体原件通常已经压缩，使用 ZIP 存储模式，导入时直接切片，无需整包解压。
const manifest = 'canvas.json';
const maxManifest = 32 * 1024 * 1024;
const invalid = () => { throw new Error('画布压缩包损坏或格式不支持'); };
const mediaPath = (key, type) => `media/${key}.${type.split('/')[1].split('+')[0]}`;

export async function readCanvasFolder(files) {
  const entries = new Map();
  let root;
  for (const file of files) {
    const [folder, ...parts] = file.webkitRelativePath.split('/');
    root ??= folder;
    if (!folder || root !== folder || parts.some(part => !part || part === '..' || part === '.')) invalid();
    const path = parts.join('/');
    if (entries.has(path)) invalid();
    entries.set(path, file.file ?? file);
  }
  const data = entries.get(manifest);
  if (!data) throw new Error('未识别到米悠画布，请选择包含 canvas.json 的文件夹');
  if (data.size > maxManifest) invalid();
  return {
    text: await data.text(),
    media(key, type) {
      if (!/^media-[1-9]\d*$/.test(key)) invalid();
      const file = entries.get(mediaPath(key, type));
      if (!file?.size) return null;
      return new File([file], file.name, { type });
    },
  };
}

export const LARGE_CANVAS_BYTES = 100 * 1024 * 1024;

export function createCanvasArchive(signal, onLarge) {
  const parts = [];
  let size = 0;
  let count = 0;
  const zip = new Zip((error, chunk) => {
    if (error) throw error;
    const previous = size;
    size += chunk.length;
    if (previous <= LARGE_CANVAS_BYTES && size > LARGE_CANVAS_BYTES) onLarge?.();
    if (size >= 0xffffffff) throw new Error('画布超过普通压缩包的4GB容量，请拆分画布');
    parts.push(new Blob([chunk]));
  });
  async function add(path, blob) {
    if (++count >= 65535) throw new Error('画布素材数量超过压缩包容量');
    const entry = new ZipPassThrough(path);
    zip.add(entry);
    for (let start = 0; start < blob.size; start += 1024 * 1024) {
      signal?.throwIfAborted();
      entry.push(new Uint8Array(await blob.slice(start, start + 1024 * 1024).arrayBuffer()));
    }
    entry.push(new Uint8Array(), true);
  }
  return {
    addMedia: (key, blob) => add(mediaPath(key, blob.type), blob),
    async finish(text) {
      const data = new Blob([text]);
      if (data.size > maxManifest) throw new Error('画布结构数据过大，请拆分画布');
      await add(manifest, data);
      zip.end();
      return new Blob(parts, { type: 'application/zip' });
    },
  };
}

export async function readCanvasArchive(blob, signal) {
  const files = await readStoredZip(blob, {
    signal, invalid,
    accept: (path, size) => path === manifest ? size <= maxManifest : /^media\/media-\d+\.[a-z0-9.-]+$/.test(path),
  });
  if (!files.has(manifest)) invalid();
  return {
    text: await files.get(manifest).text(),
    media(key, type) {
      const path = mediaPath(key, type);
      if (!files.has(path)) invalid();
      return new File([files.get(path)], path.slice(6), { type });
    },
  };
}
