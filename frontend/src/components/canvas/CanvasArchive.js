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
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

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

// 仅接受本应用生成的无注释、无压缩、无额外字段的普通 ZIP。
export async function readCanvasArchive(blob, signal) {
  const view = async (start, length) => new DataView(await blob.slice(start, start + length).arrayBuffer());
  if (blob.size < 22) invalid();
  const end = await view(blob.size - 22, 22);
  const offset = end.getUint32(16, true);
  const length = end.getUint32(12, true);
  if (end.getUint32(0, true) !== 0x06054b50 || offset + length !== blob.size - 22 || length > 16 * 1024 * 1024) invalid();
  const dir = await view(offset, length);
  const files = new Map();
  let cursor = 0, next = 0;
  for (let i = 0; i < end.getUint16(10, true); i++) {
    signal?.throwIfAborted();
    if (cursor + 46 > length || dir.getUint32(cursor, true) !== 0x02014b50 || dir.getUint16(cursor + 10, true) !== 0) invalid();
    const size = dir.getUint32(cursor + 24, true);
    const n = dir.getUint16(cursor + 28, true);
    const start = next + 30 + n;
    if (cursor + 46 + n > length || dir.getUint32(cursor + 42, true) !== next || start + size + 16 > offset
      || dir.getUint32(cursor + 20, true) !== size) invalid();
    const path = new TextDecoder().decode(new Uint8Array(dir.buffer, cursor + 46, n));
    if (files.has(path) || (path === manifest ? size > maxManifest : !/^media\/media-\d+\.[a-z0-9.-]+$/.test(path))) invalid();
    const data = blob.slice(start, start + size);
    let crc = -1;
    for (let p = 0; p < size; p += 1024 * 1024) {
      signal?.throwIfAborted();
      const bytes = new Uint8Array(await data.slice(p, p + 1024 * 1024).arrayBuffer());
      for (let j = 0; j < bytes.length; j++) crc = crcTable[(crc ^ bytes[j]) & 255] ^ (crc >>> 8);
    }
    if ((~crc >>> 0) !== dir.getUint32(cursor + 16, true)) invalid();
    files.set(path, data);
    next = start + size + 16;
    cursor += 46 + n;
  }
  if (cursor !== length || next !== offset || !files.has(manifest)) invalid();
  return {
    text: await files.get(manifest).text(),
    media(key, type) {
      const path = mediaPath(key, type);
      if (!files.has(path)) invalid();
      return new File([files.get(path)], path.slice(6), { type });
    },
  };
}
