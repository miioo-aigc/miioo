const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

// 仅接受本应用生成的无注释、无压缩、无额外字段的普通 ZIP。
export async function readStoredZip(blob, { signal, accept, invalid }) {
  signal?.throwIfAborted();
  const view = async (start, length) => new DataView(await blob.slice(start, start + length).arrayBuffer());
  if (blob.size < 22) invalid();
  const end = await view(blob.size - 22, 22);
  const offset = end.getUint32(16, true);
  const length = end.getUint32(12, true);
  if (end.getUint32(0, true) !== 0x06054b50 || offset + length !== blob.size - 22 || length > 16 * 1024 * 1024) invalid();
  const dir = await view(offset, length);
  const files = new Map();
  const decoder = new TextDecoder();
  let cursor = 0, next = 0;
  for (let i = 0; i < end.getUint16(10, true); i++) {
    signal?.throwIfAborted();
    if (cursor + 46 > length || dir.getUint32(cursor, true) !== 0x02014b50 || dir.getUint16(cursor + 10, true) !== 0) invalid();
    // fflate 的流式写入使用 16 字节的数据描述符。服务端打包时已知大小，直接写文件头。
    const flags = dir.getUint16(cursor + 8, true);
    if (flags & ~0x0808 || dir.getUint16(cursor + 30, true) || dir.getUint16(cursor + 32, true)) invalid();
    const descriptor = flags & 8 ? 16 : 0;
    const size = dir.getUint32(cursor + 24, true);
    const n = dir.getUint16(cursor + 28, true);
    const start = next + 30 + n;
    if (cursor + 46 + n > length || dir.getUint32(cursor + 42, true) !== next || start + size + descriptor > offset
      || dir.getUint32(cursor + 20, true) !== size) invalid();
    const path = decoder.decode(new Uint8Array(dir.buffer, cursor + 46, n));
    if (files.has(path) || !accept(path, size)) invalid();
    const data = blob.slice(start, start + size);
    let crc = -1;
    for (let p = 0; p < size; p += 1024 * 1024) {
      signal?.throwIfAborted();
      const bytes = new Uint8Array(await data.slice(p, p + 1024 * 1024).arrayBuffer());
      for (let j = 0; j < bytes.length; j++) crc = crcTable[(crc ^ bytes[j]) & 255] ^ (crc >>> 8);
    }
    if ((~crc >>> 0) !== dir.getUint32(cursor + 16, true)) invalid();
    files.set(path, data);
    next = start + size + descriptor;
    cursor += 46 + n;
  }
  if (cursor !== length || next !== offset) invalid();
  signal?.throwIfAborted();
  return files;
}
