import test from 'node:test';
import assert from 'node:assert/strict';
import { modelFailureMessage, resolvePublicErrorMessage } from '../src/utils/ProviderModelMessages.js';
import { formatCreationTaskFailure } from '../src/utils/CreationTaskFailureMessage.js';

test('嵌套供应商响应不泄露追踪信息', () => {
  const raw = JSON.stringify({ credits: 0, task_type: '图片生成', err_msg: 'HTTP request failed with status 400: ' + JSON.stringify({ reason: 'CreditInsufficient', message: 'insufficient credits', trace_id: 'private' }) });
  for (const value of [formatCreationTaskFailure(raw), resolvePublicErrorMessage({ message: raw }), modelFailureMessage(JSON.parse(raw))]) {
    assert.equal(value, '当前模型供应商余额或额度不足，请充值或切换供应商后重试');
  }
});

test('状态码、零积分和输入内容不能作为额度依据', () => {
  assert.equal(modelFailureMessage('{"credits":0,"status":400,"prompt":"insufficient credits"}'), '生成失败，请稍后重试');
  assert.equal(modelFailureMessage('首帧尺寸不符合要求', undefined, 'MODEL_UPSTREAM_ERROR'), '首帧尺寸不符合要求');
  assert.equal(resolvePublicErrorMessage({ message: '项目无权访问', code: 'PERMISSION_DENIED' }), '项目无权访问');
});

test('模型通用分类', () => {
  for (const [code, expected] of [['MODEL_AUTH_FAILED', /密钥无效/], ['MODEL_PERMISSION_DENIED', /无权/], ['MODEL_RATE_LIMITED', /频繁/], ['CONTENT_SAFETY_BLOCKED', /审核/], ['UPSTREAM_UNAVAILABLE', /繁忙/], ['MODEL_TIMEOUT', /超时/]]) assert.match(modelFailureMessage(null, undefined, code), expected);
});
