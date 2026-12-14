import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const source = readFileSync(new URL('../src/components/ApiConfigModal.jsx', import.meta.url), 'utf8');
const lockSource = source.slice(
  source.indexOf('const primaryPending ='),
  source.indexOf('const TAB_SLIDE_DURATION'),
);

function createLock(getGeneration) {
  return new Function(
    'getAuthSessionGeneration',
    'createProviderEnableQueue',
    'apiUpdateProvider',
    'apiListProviders',
    'otherModelPending',
    `${lockSource}; return { acquirePrimaryRequest, getPrimaryPending, pendingOtherModels };`,
  )(() => getGeneration(), () => ({}), () => {}, () => {}, new Map());
}

test('同账号拒绝重复主配置请求，切账号可使用独立锁', () => {
  let generation = 0;
  const locks = createLock(() => generation);
  const first = locks.acquirePrimaryRequest(() => true);
  assert.ok(first);
  assert.equal(locks.acquirePrimaryRequest(() => true), null);
  generation += 1;
  const second = locks.acquirePrimaryRequest(() => true);
  assert.ok(second);
  assert.notEqual(second, first);
  first.finish();
  second.finish();
});

test('请求结束后释放对应账号锁，不释放新账号锁', async () => {
  let generation = 0;
  const locks = createLock(() => generation);
  const old = locks.acquirePrimaryRequest(() => true);
  generation += 1;
  const current = locks.acquirePrimaryRequest(() => true);
  old.finish();
  assert.equal(locks.getPrimaryPending(), current);
  current.finish();
  assert.equal(locks.getPrimaryPending(), undefined);
  await old.done;
  await current.done;
});

test('模型写入使用 modelRef、expectedRevision，并在成功后重读目录', () => {
  const mutate = source.slice(
    source.indexOf('const mutateOnelinkModel'),
    source.indexOf('const toggleOnelinkModel'),
  );
  assert.match(mutate, /modelRef: target\.modelRef/);
  assert.match(mutate, /expectedRevision: state\.onelinkRevision/);
  assert.match(mutate, /await loadModelsFromBackend/);
  assert.match(mutate, /PROVIDER_REVISION_CONFLICT/);
  assert.doesNotMatch(mutate, /apiDeleteModel/);
});

test('关闭或切换账号会使初始化、模型读取和测试请求失效', () => {
  assert.match(source, /providerSession\.current \+= 1/);
  assert.match(source, /modelScope\.current \+= 1/);
  assert.match(source, /oneLinkTestRequest\.current \+= 1/);
  assert.match(source, /getAuthSessionGeneration\(\) === auth/);
});
