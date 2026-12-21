const extensions = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/avif': 'avif', 'image/gif': 'gif' };
const imageSuffix = /\.(?:png|jpe?g|webp|avif|gif|bmp|heic|heif|tiff?)$/i;

export async function detectImageType(blob) {
  const bytes = new Uint8Array(await blob.slice(0, 128).arrayBuffer());
  const tag = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4));
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n)) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (tag(0) === 'RIFF' && tag(8) === 'WEBP') return 'image/webp';
  if (tag(0) === 'GIF8' && [55, 57].includes(bytes[4]) && bytes[5] === 97) return 'image/gif';
  if (tag(4) === 'ftyp') {
    const end = Math.min(bytes.length, new DataView(bytes.buffer).getUint32(0));
    for (let i = 8; i + 4 <= end; i += 4) {
      if (i !== 12 && ['avif', 'avis'].includes(tag(i))) return 'image/avif';
    }
  }
  return '';
}

function imageName(name, type) {
  const ext = extensions[type];
  if (name.toLowerCase().endsWith('.' + ext) || (ext === 'jpg' && /\.jpeg$/i.test(name))) return name;
  return (name.replace(imageSuffix, '') || '图片') + '.' + ext;
}

export async function prepareImageDownload(blob, filename) {
  const type = await detectImageType(blob);
  if (!type) return { blob, filename };
  return { blob: type === blob.type ? blob : blob.slice(0, blob.size, type), filename: imageName(filename, type) };
}

async function encodePng(bitmap) {
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  try {
    canvas.getContext('2d').drawImage(bitmap, 0, 0);
    const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
    if (!png?.size) throw new Error('图片转换失败');
    return png;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export async function normalizeImageUpload(file) {
  if (!(file instanceof Blob) || (!extensions[file.type] && !imageSuffix.test(file.name))) return file;
  const type = await detectImageType(file);
  if (!type) {
    if (extensions[file.type] || /\.(?:png|jpe?g|webp|avif|gif)$/i.test(file.name)) {
      throw new Error('图片格式不受支持或文件已损坏，请重新选择图片');
    }
    return file;
  }
  const source = type === file.type ? file : file.slice(0, file.size, type);
  const convert = type === 'image/avif';
  let bitmap;
  let output = source;
  try {
    bitmap = await createImageBitmap(source);
    if (convert) output = await encodePng(bitmap);
  } catch {
    throw new Error(convert ? '无法转换此 AVIF 图片，请导出为 PNG 或 JPG 后重新上传' : '图片无法解码或已损坏，请重新选择图片');
  } finally {
    bitmap?.close();
  }
  if (convert && output.size > 20 * 1024 * 1024) throw new Error('转换后的图片超过20MB，请缩小图片后重新上传');
  const name = imageName(file.name || '图片', output.type);
  if (name === file.name && output === file) return file;
  return new File([output], name, { type: output.type, lastModified: file.lastModified });
}

// 保留同名字段、顺序和调用方指定的安全文件名，重试时可直接复用。
export async function normalizeImageForm(form) {
  const result = new FormData();
  for (const [key, value] of form.entries()) {
    if (typeof value === 'string') result.append(key, value);
    else {
      const file = await normalizeImageUpload(value);
      result.append(key, file, file.name);
    }
  }
  return result;
}
