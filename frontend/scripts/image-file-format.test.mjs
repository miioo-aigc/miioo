import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeImageForm, normalizeImageUpload, prepareImageDownload } from '../src/utils/ImageFileFormat.js';

const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');
const avif = new File(['\0\0\0\x18ftypavif\0\0\0\0mif1avif'], '主体.png', { type: 'image/png' });

test('下载按文件头纠正两种错误后缀，保留原数据', async () => {
  const ring = await prepareImageDownload(new Blob([png], { type: 'image/jpeg' }), '戒指.jpg');
  assert.equal(ring.filename, '戒指.png');
  assert.deepEqual(Buffer.from(await ring.blob.arrayBuffer()), png);
  assert.equal((await prepareImageDownload(avif, avif.name)).filename, '主体.avif');
});

test('表单保留同名字段，纠正图片类型，不重新编码普通图片', async t => {
  globalThis.createImageBitmap = async () => ({ close() {} });
  t.after(() => { delete globalThis.createImageBitmap; });
  const form = new FormData();
  form.append('file', '说明');
  form.append('file', new File([png], 'ring.jpg', { type: 'image/jpeg' }));
  const [text, file] = (await normalizeImageForm(form)).getAll('file');
  assert.equal(text, '说明');
  assert.equal(file.name, 'ring.png');
  assert.equal(file.type, 'image/png');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
});

test('模拟浏览器解码，AVIF 上传使用转换后的 PNG 内容', async t => {
  let decoded;
  globalThis.createImageBitmap = async source => { decoded = source.type; return { width: 1, height: 1, close() {} }; };
  globalThis.document = { createElement: () => ({ getContext: () => ({ drawImage() {} }), toBlob: (cb, type) => cb(new Blob([png], { type })) }) };
  t.after(() => { delete globalThis.createImageBitmap; delete globalThis.document; });
  const file = await normalizeImageUpload(avif);
  assert.equal(decoded, 'image/avif');
  assert.equal(file.type, 'image/png');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
});

test('损坏的图片在上传前拦截，非图片文件保持原样', async () => {
  await assert.rejects(normalizeImageUpload(new File(['broken'], '坏图.jpg')), /损坏/);
  const video = new File(['video'], '视频.mp4', { type: 'video/mp4' });
  assert.equal(await normalizeImageUpload(video), video);
});
