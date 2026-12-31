import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { maskOneLinkKey } from '../src/components/apiConfig/OneLinkKey.js';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const configSource = read('src/api/config.js');
const modalSource = read('src/components/ApiConfigModal.jsx');

test('全局 API 只展示首尾各四位，短 Key 不显示原文', () => {
  assert.equal(maskOneLinkKey('  abcd-private-wxyz  '), 'abcd********wxyz');
  assert.equal(maskOneLinkKey('1234X6789'), '1234********6789');
  assert.equal(maskOneLinkKey('12345678'), '********');
  assert.equal(maskOneLinkKey('short'), '********');
  assert.equal(maskOneLinkKey('  '), '');
});

test('OneLink 配置只使用 v1 本人配置与凭据接口', () => {
  assert.match(configSource, /const PROVIDER_URL = '\/api\/v1\/providers\/onelink'/);
  assert.match(configSource, /writeProvider\('\/credential'/);
  assert.match(configSource, /writeProvider\('\/test'/);
  assert.match(configSource, /writeProvider\('\/models'/);
  assert.doesNotMatch(configSource, /\/api\/providers(?:\/|`|\?)/);
  assert.doesNotMatch(configSource, /\/api\/models(?:\/|`|\?)/);
});

test('新 Key 必须先保存，再测试，再读取目录', () => {
  const save = modalSource.indexOf('await apiSaveProviderCredential');
  const test = modalSource.indexOf('await apiTestConnection()', save);
  const reload = modalSource.indexOf('await loadModelsFromBackend', test);
  assert.ok(save >= 0 && test > save && reload > test);
  assert.match(modalSource, /status === 'connected'/);
});

test('目录失败不会当成空目录，已存在列表保持到用户重新读取', () => {
  const loadBlock = modalSource.slice(
    modalSource.indexOf('const loadModelsFromBackend'),
    modalSource.indexOf('const initializeFromBackend'),
  );
  assert.match(loadBlock, /reportFailure/);
  assert.match(loadBlock, /throw err/);
});

test('revision 冲突保留接口保护并沿用错误提示', () => {
  assert.match(configSource, /PROVIDER_REVISION_CONFLICT/);
  assert.match(configSource, /error\.currentProvider = await apiGetProvider/);
  assert.doesNotMatch(modalSource, /<ProviderRevisionDialog/);
  assert.match(modalSource, /expectedRevision: state\.onelinkRevision/);
});

test('模型默认按钮保持 2.5 文案，不向用户暴露“设为个人”', () => {
  assert.match(modalSource, /model\.isDefault \? '默认中' : '设为默认'/);
  assert.doesNotMatch(modalSource, /设为个人/);
});
