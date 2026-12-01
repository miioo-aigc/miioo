import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const creationPage = readFileSync(new URL('../src/pages/CreationPage.jsx', import.meta.url), 'utf8');
const assetsPanel = readFileSync(new URL('../src/components/assets/AssetsCreativePanel.jsx', import.meta.url), 'utf8');

test('创作页仅在图片历史请求中跳过总数统计', () => {
  assert.equal((creationPage.match(/if \(tab === 'image'\) requestParams\.include_total = false;/g) || []).length, 2);
  assert.match(creationPage, /networkResp\?\.has_more \?\? networkResp\?\.hasMore/);
  assert.match(creationPage, /pageResp\?\.has_more \?\? pageResp\?\.hasMore/);
});

test('资产页仅在图片历史请求中跳过总数统计并使用 has_more 翻页', () => {
  assert.equal((assetsPanel.match(/if \(tab === 'image'\) requestParams\.include_total = false;/g) || []).length, 1);
  assert.match(assetsPanel, /resp\?\.has_more \?\? resp\?\.hasMore/);
  assert.equal(assetsPanel.includes('Math.ceil(total'), false);
});
