import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSeedanceUpload } from '../src/components/assets/SeedanceUploadValidation.js';
let dimensions = [600, 600];
let duration = 5;
globalThis.Image = class { set src(v) { void v; [this.naturalWidth, this.naturalHeight] = dimensions; queueMicrotask(() => this.onload()); } };
globalThis.window = globalThis;
globalThis.document = { createElement() { return { duration, videoWidth: 640, videoHeight: 640, removeAttribute() {}, load() {}, set src(v) { void v; queueMicrotask(() => this.onloadedmetadata()); } }; } };
URL.createObjectURL = () => 'blob:test';
URL.revokeObjectURL = () => {};
const file = (name, size = 1024) => ({ name, size });
const MiB = 1024 * 1024;
test('不支持的格式在读取媒体前拒绝', async () => {
  for (const ext of ['gif', 'heic', 'mp3', 'wav', 'avif']) assert.match((await validateSeedanceUpload(file(`test.${ext}`))).error, /不支持/);
});
test('支持的图片格式及20MiB包含边界', async () => {
  for (const ext of ['JPEG', 'jpg', 'png', 'webp']) assert.equal((await validateSeedanceUpload(file(`test.${ext}`, 20 * MiB))).type, 'image');
  assert.match((await validateSeedanceUpload(file('test.png', 20 * MiB + 1))).error, /20MiB/);
});
test('图片尺寸和比例含边界，越界拒绝', async () => {
  for (const size of [[300, 750], [750, 300], [6000, 6000]]) { dimensions = size; assert.equal((await validateSeedanceUpload(file('test.png'))).type, 'image'); }
  for (const size of [[299, 600], [6001, 6000], [300, 751], [751, 300], [0, 600]]) { dimensions = size; assert.ok((await validateSeedanceUpload(file('test.png'))).error); }
});
test('视频50MiB含边界并保留原时长校验', async () => {
  for (const ext of ['mp4', 'mov']) assert.equal((await validateSeedanceUpload(file(`test.${ext}`, 50 * MiB))).type, 'video');
  assert.match((await validateSeedanceUpload(file('test.mp4', 50 * MiB + 1))).error, /50MiB/);
  duration = 16; assert.match((await validateSeedanceUpload(file('test.mp4'))).error, /2 到 15/);
});
