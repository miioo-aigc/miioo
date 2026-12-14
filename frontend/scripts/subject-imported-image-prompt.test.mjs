import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const mapperSource = await readFile(new URL('../src/components/subject/SubjectImageMappers.js', import.meta.url), 'utf8');

test('from-asset 返回和旧来源资产候选图都不继承提示词', () => {
  assert.match(mapperSource, /const importedFromAsset = image.source === 'asset-library' || sourceAssetId != null/);
  assert.ok(mapperSource.includes('prompt: importedFromAsset ? null : image.prompt'));
  assert.ok(mapperSource.includes('inputPrompt: importedFromAsset ? null'));
});

test('主体资产回填不透传画布或创作资产提示词', () => {
  const mapSubjectAssetsBlock = mapperSource.slice(
    mapperSource.indexOf('export function mapSubjectAssets'),
    mapperSource.indexOf('export function mapReferenceImages'),
  );
  assert.match(mapSubjectAssetsBlock, /prompt: null/);
  assert.match(mapSubjectAssetsBlock, /inputPrompt: null/);
  assert.doesNotMatch(mapSubjectAssetsBlock, /prompt: asset.prompt/);
});

test('主体详情只展示资产提示词，不回退当前主体表单', async () => {
  const source = await readFile(new URL('../src/components/subject/SubjectImageList.jsx', import.meta.url), 'utf8');
  assert.ok(source.includes('useSubjectImagePrompt(detailImages[detailIndex], mediaDetailOpen)'));
  assert.ok(!source.includes('? promptText'));
  assert.ok(!source.includes('hidePromptForImportedSource'));
});
