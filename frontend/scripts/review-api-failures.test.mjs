import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { SourceTextModule, SyntheticModule } from 'node:vm';

// 在请求边界模拟结果；真实请求序列化和手机验证码由会话契约测试覆盖。
async function load(file, overrides = {}) {
  const unexpected = () => assert.fail('调用了未声明的接口');
  const deps = {
    './request.js': {
      getAuthSessionGeneration: () => 1, getAuthSessionUserId: () => 'u',
      assertAuthSessionGeneration: value => assert.equal(value, 1),
      getAuthRequestSignal: signal => signal,
      changeCookieSession: run => run(new AbortController().signal, true),
      requestJson: unexpected, clearAuthSession: unexpected,
    },
    './Announcements.js': { apiGetUserAnnouncements: unexpected, apiGetLatestAnnouncementPopup: unexpected, apiMarkAnnouncementRead: unexpected },
    './auth.js': { apiRestoreSession: unexpected },
    './MediaAssets.js': { apiUploadMediaAsset: unexpected },
    './config.js': { apiGetProvider: unexpected, apiUpdateProvider: unexpected },
  };
  const mod = new SourceTextModule(readFileSync(new URL(`../src/api/${file}.js`, import.meta.url), 'utf8'));
  await mod.link(path => {
    assert.ok(deps[path], path);
    const names = Object.keys(deps[path]);
    return new SyntheticModule(names, function () {
      for (const name of names) this.setExport(name, overrides[name] ?? deps[path][name]);
    });
  });
  await mod.evaluate();
  return mod.namespace;
}

for (const status of [400, 401, 403, 422, 500]) {
  test(`资料、头像、解绑、注销和通知保留请求失败 ${status}`, async () => {
    const failure = Object.assign(new Error('失败'), { status });
    const reject = async () => { throw failure; };
    const api = await load('user', { requestJson: reject, apiUploadMediaAsset: reject });
    for (const invoke of [() => api.apiUpdateProfile({ name: '新昵称' }), () => api.apiPrepareAvatar(new Blob()),
      () => api.apiUnbindWechat(), () => api.apiUnbindOnelink(), () => api.apiDeleteAccount(), () => api.apiGetNotifications()]) {
      await assert.rejects(invoke(), error => error === failure);
    }
  });
}

test('注销仅在明确成功后清理会话，有无验证码均按实际输入发送', async () => {
  let cleared = 0;
  const calls = [];
  const api = await load('user', {
    requestJson: async (url, options) => {
      assert.equal(url, '/api/v1/me');
      assert.equal(options.method, 'DELETE');
      calls.push(options.body);
      return calls.length === 1 ? {} : { status: true };
    },
    clearAuthSession: opts => { assert.equal(opts.notify, true); cleared++; },
  });
  await assert.rejects(api.apiDeleteAccount(), /未确认/);
  assert.equal(cleared, 0);
  await api.apiDeleteAccount('123456');
  assert.deepEqual(calls, [{}, { code: '123456' }]);
  assert.equal(cleared, 1);
});

test('解绑后重新核对同账号与绑定状态，拒绝过期资料', async () => {
  let profile;
  const api = await load('user', { requestJson: async (url, options) => {
    if (options.method === 'DELETE') { assert.equal(url, '/api/v1/me/wechat'); return {}; }
    assert.equal(url, '/api/v1/me/profile?view=display');
    return profile;
  } });
  for (profile of [{ userId: 'other', wechatBound: false }, { userId: 'u', wechatBound: true }]) {
    await assert.rejects(api.apiUnbindWechat(), /未确认/);
  }
  profile = { userId: 'u', wechatBound: false };
  assert.equal(await api.apiUnbindWechat(), profile);
});

test('唯一登录方式不能解绑，保留原错误码并提示用户', async () => {
  const api = await load('user', { requestJson: async () => { throw Object.assign(Error(), { code: 'LAST_LOGIN_METHOD' }); } });
  await assert.rejects(api.apiUnbindOnelink(), { code: 'LAST_LOGIN_METHOD', message: /唯一/ });
});

test('资料局部更新不发送另一字段，头像使用上传后的资产编号', async () => {
  const bodies = [];
  const api = await load('user', {
    requestJson: async (_, { method, body }) => { assert.equal(method, 'PATCH'); bodies.push(JSON.parse(JSON.stringify(body))); },
    apiUploadMediaAsset: async () => ({ assetId: 'asset' }),
  });
  await api.apiUpdateProfile({ name: '新昵称' });
  await api.apiUpdateProfile({ avatarAssetId: await api.apiPrepareAvatar(new Blob([], { type: 'image/png' })) });
  assert.deepEqual(bodies, [{ name: '新昵称' }, { avatarAssetId: 'asset' }]);
});

test('动图头像转换使用上传结果和同一取消信号', async () => {
  const { signal } = new AbortController();
  const api = await load('user', {
    apiUploadMediaAsset: async (_, options) => { assert.equal(options.signal, signal); return { assetId: 'original' }; },
    requestJson: async (url, options) => {
      assert.equal(url, '/api/v1/me/profile/avatar/normalize');
      assert.equal(options.signal, signal);
      assert.deepEqual(options.body, { sourceAssetId: 'original' });
      return { avatarAssetId: 'normalized' };
    },
  });
  assert.equal(await api.apiPrepareAvatar(new Blob([], { type: 'image/gif' }), { signal }), 'normalized');
});

test('消息追加缺少游标时不重复读取首页，断网保留错误身份', async () => {
  const failure = Object.assign(Error('断网'), { isNetworkError: true });
  const api = await load('user', { requestJson: async () => { throw failure; } });
  await assert.rejects(api.apiGetNotifications({ page: 2 }), /游标/);
  await assert.rejects(api.apiGetNotifications(), error => error === failure);
});

test('水印读取和保存失败均透传，不误判为空结果或保存成功', async () => {
  const failure = Object.assign(Error('失败'), { status: 500 });
  const reject = async () => { throw failure; };
  const api = await load('settings', { apiGetProvider: reject, apiUpdateProvider: reject });
  await assert.rejects(api.apiGetWatermarkSettings(), error => error === failure);
  await assert.rejects(api.apiUpdateWatermarkSettings({}), error => error === failure);
});

test('水印保留关闭值和修订号，写冲突不自动覆盖', async () => {
  const { signal } = new AbortController();
  let writes = 0;
  const api = await load('settings', { apiUpdateProvider: async input => {
    writes++;
    assert.deepEqual(input, { expectedRevision: 8, defaultImageWatermark: false, defaultVideoWatermark: true, signal });
    throw Object.assign(Error('冲突'), { status: 409 });
  } });
  await assert.rejects(api.apiUpdateWatermarkSettings({ expectedRevision: 8, defaultImageWatermark: false, imageWatermark: true, videoWatermark: true }, { signal }), { status: 409 });
  assert.equal(writes, 1);
});
