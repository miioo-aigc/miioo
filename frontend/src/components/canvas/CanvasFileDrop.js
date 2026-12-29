async function children(directory) {
  const reader = directory.createReader();
  const entries = [];
  for (;;) {
    const batch = await new Promise((resolve, reject) => reader.readEntries(resolve, reject));
    if (!batch.length) return entries;
    entries.push(...batch);
  }
}

async function folderFiles(directory) {
  const entries = await children(directory);
  const manifest = entries.find(entry => entry.isFile && entry.name === 'canvas.json');
  if (!manifest) throw new Error('请选择包含 canvas.json 的画布文件夹');
  const media = entries.find(entry => entry.isDirectory && entry.name === 'media');
  const files = [await manifest.file()];
  if (media) {
    for (const entry of await children(media)) {
      if (entry.isFile && /^media-\d+\.[\w.-]+$/.test(entry.name)) files.push(await entry.file());
    }
  }
  return files;
}

function fromEntry(entry, prefix = 'canvas/') {
  return {
    name: entry.name, isFile: entry.isFile, isDirectory: entry.isDirectory,
    file: () => new Promise((resolve, reject) => entry.file(file => {
      resolve({ file, webkitRelativePath: prefix + file.name });
    }, reject)),
    createReader() {
      const reader = entry.createReader();
      return { readEntries: (done, fail) => reader.readEntries(items => done(items.map(item => fromEntry(item, prefix + entry.name + '/'))), fail) };
    },
  };
}

export function canvasDropSource(transfer) {
  const items = Array.from(transfer.items || []).filter(item => item.kind === 'file');
  const folder = items.map(item => item.webkitGetAsEntry?.()).find(entry => entry?.isDirectory);
  const files = Array.from(transfer.files || []);
  const file = files.find(item => /\.(zip|miioo|miioo\.json)$|^canvas\.json$/i.test(item.name));
  if (!folder && !file) return null;
  if (items.length > 1 || files.length > 1) return () => { throw new Error('请每次只拖入一个画布文件或文件夹'); };
  return folder ? () => folderFiles(fromEntry(folder, '')) : () => file;
}

export async function chooseCanvasFolder(handle) {
  const folder = await window.showDirectoryPicker({ startIn: handle });
  const manifest = await folder.getFileHandle('canvas.json');
  if (!await manifest.isSameEntry(handle)) throw new Error('请选择刚才所选画布文件所在的文件夹');
  const files = [{ file: await manifest.getFile(), webkitRelativePath: 'canvas/canvas.json' }];
  let media;
  try { media = await folder.getDirectoryHandle('media'); }
  catch (error) { if (error.name !== 'NotFoundError') throw error; }
  if (media) for await (const entry of media.values()) {
    if (entry.kind === 'file' && /^media-\d+\.[\w.-]+$/.test(entry.name)) {
      files.push({ file: await entry.getFile(), webkitRelativePath: `canvas/media/${entry.name}` });
    }
  }
  return files;
}
