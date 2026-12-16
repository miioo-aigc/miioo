import { Zip, ZipPassThrough } from 'fflate';

export async function buildAssetZip({ directories, files }, read, signal) {
  if (!Array.isArray(directories) || !Array.isArray(files) || !directories.length && !files.length) throw new Error('下载清单为空');
  const paths = new Set();
  function pathOf(entry) {
    const path = Array.isArray(entry.path) ? entry.path.join('/') : entry.path;
    if (typeof path !== 'string' || path.includes(String.fromCharCode(0)) || path.includes('\\') || path.includes(':')) throw new Error('无效的压缩包路径');
    const name = path.replace(/\/$/, '');
    if (name.split('/').some(s => !s || s === '.' || s === '..') || paths.has(name)) throw new Error('压缩包路径重复或无效');
    paths.add(name);
    return name;
  }
  const folders = directories.map(pathOf);
  const names = files.map(pathOf);
  const size = files.reduce((sum, file) => sum + file.size, 0);
  if (!Number.isSafeInteger(size) || size > 0xffffffff - 1048576 || paths.size >= 65535) throw new Error('压缩包过大，请分批下载');
  const parts = [];
  let failure;
  const archive = new Zip((error, chunk) => { if (error) failure = error; else parts.push(chunk); });
  try {
    signal?.throwIfAborted();
    for (const folder of folders) {
      const entry = new ZipPassThrough(folder + '/');
      archive.add(entry);
      entry.push(new Uint8Array(), true);
    }
    for (const [index, file] of files.entries()) {
      signal?.throwIfAborted();
      const blob = await read(file, index);
      if (blob.size !== file.size) throw new Error('下载文件不完整');
      const entry = new ZipPassThrough(names[index]);
      archive.add(entry);
      for (let offset = 0; offset < blob.size; offset += 1048576) {
        signal?.throwIfAborted();
        entry.push(new Uint8Array(await blob.slice(offset, offset + 1048576).arrayBuffer()));
        if (failure) throw failure;
      }
      entry.push(new Uint8Array(), true);
    }
    signal?.throwIfAborted();
    archive.end();
    if (failure) throw failure;
    return new Blob(parts, { type: 'application/zip' });
  } catch (error) { archive.terminate(); throw error; }
}
