import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const settings = read('src/api/settings.js');
const watermark = read('src/components/WatermarkSettingsModal.jsx');
const voices = read('src/api/voices.js');
const modelAdapter = read('src/utils/ModelDirectoryAdapter.js');

test('水印直接读写 OneLink ProviderView，并携带 revision', () => {
  assert.match(settings, /apiGetProvider/);
  assert.match(settings, /defaultImageWatermark/);
  assert.match(settings, /defaultVideoWatermark/);
  assert.match(watermark, /expectedRevision: revision/);
  assert.doesNotMatch(watermark, /<ProviderRevisionDialog/);
});

test('未配置 OneLink 时水印弹窗保持只读并提示配置 Key', () => {
  assert.match(watermark, /provider === null \? 'unconfigured' : 'ready'/);
  assert.match(watermark, /请先配置 OneLinkAI API Key/);
  assert.match(watermark, /disabled=\{loading \|\| readState !== 'ready'/);
});

test('音色目录使用稳定 voiceRef、游标翻页和 v1 收藏/删除入口', () => {
  assert.match(voices, /const AUDIO_VOICES = '\/api\/v1\/audio\/voices'/);
  assert.match(voices, /cursor = page\.nextCursor/);
  assert.match(voices, /voice_id: voice\.voiceRef/);
  assert.match(voices, /method: 'PATCH'/);
  assert.match(voices, /body: \{ favorite \}/);
  assert.match(voices, /method: 'DELETE'/);
});

test('音色试听通过本人资产短期地址懒加载，不把 assetId 当地址', () => {
  assert.match(voices, /previewAssetId/);
  assert.match(voices, /\/api\/v1\/assets\/\$\{encodeURIComponent\(previewAssetId\)\}/);
  assert.match(voices, /asset\?\.playbackUrl \|\| asset\?\.downloadUrl/);
});

test('模型能力不从名称猜测，上下文与图片参数来自服务端目录', () => {
  assert.match(modelAdapter, /availability\?\.adaptation\?\.metadata/);
  assert.match(modelAdapter, /imageParameters\.allowedAspectRatios/);
  assert.match(modelAdapter, /imageParameters\.allowedSizes/);
  assert.match(modelAdapter, /maxReferenceImages/);
  assert.doesNotMatch(modelAdapter, /includes\(['"]seedance|startsWith\(['"]kling|includes\(['"]gpt/i);
});
