import test from 'node:test';
import assert from 'node:assert/strict';
import { readSubjectImagePrompt, getSubjectImagePromptAssetId } from '../src/components/subject/SubjectImagePrompt.js';

test('读取真实资产提示词，不拼接名称描述', () => {
  assert.equal(readSubjectImagePrompt({ name: '主体', description: '描述', prompt: '猫咪吃饭' }), '猫咪吃饭');
  assert.equal(readSubjectImagePrompt({ name: '主体', description: '描述' }), '');
  assert.equal(readSubjectImagePrompt({ input_prompt: '', prompt: '旧提示词' }), '');
  assert.equal(readSubjectImagePrompt({ metadata_json: JSON.stringify({ input_prompt: '原始输入' }) }), '原始输入');
  assert.equal(readSubjectImagePrompt({ metadata_json: '损坏数据' }), '');
});
test('导入图片优先回查源资产，普通生成图不误用候选编号', () => {
  assert.equal(getSubjectImagePromptAssetId({ id: 'candidate', assetId: 'copy', sourceAssetId: 'original' }), 'original');
  assert.equal(getSubjectImagePromptAssetId({ id: 'candidate', assetId: 'asset', detailSource: 'asset-library' }), 'asset');
  assert.equal(getSubjectImagePromptAssetId({ id: 'candidate', detailSource: 'ai-generated' }), null);
});
