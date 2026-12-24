import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmationFromProject as read, legacyConfirmation as legacy } from './src/utils/scriptConfirmation.js';
const project = (flag, rev) => ({ script_confirmed: flag, script_confirmation_revision: rev });
const known = read(project(true, 3));
test('失败、取消和空主体不改变确认', () => {
  for (const status of ['failed','cancelled','success']) assert.deepEqual(read({...project(true,3), status, subjects:[]}, known), known);
});
test('仅新版本允许解除确认', () => {
  for (const rev of [2,3]) assert.throws(() => read(project(false,rev), known));
  assert.equal(read(project(false,4), known).confirmed, false);
});
test('缺字段和异常类型不能撤销确认', () => {
  for (const data of [{},project(false,undefined),project('false',4)]) assert.throws(() => read(data,known));
});
test('旧版失败标记不能覆盖已解锁主体', async () => assert.equal(await legacy(null,'false',new Set(['subject'])),true));
test('明确修改优先于旧主体', async () => assert.equal(await legacy('modify','true',new Set(['subject'])),false));
test('无缓存时恢复历史主体，读取失败不判未确认', async () => {
  assert.equal(await legacy(null,null,new Set(),async()=>true),true);
  await assert.rejects(legacy(null,null,new Set(),async()=>{throw Error();}));
});
