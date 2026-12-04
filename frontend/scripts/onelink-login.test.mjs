import test from 'node:test';
import assert from 'node:assert/strict';
import { captureOnelinkCallback, CALLBACK_MESSAGES } from '../src/utils/OnelinkLoginFlow.js';
import { encryptOnelinkPayload, buildOnelinkAuthorizeUrl } from '../src/utils/OnelinkAuthorize.js';
const keyString = 'k'.repeat(32);
const payload = {url:'https://app.example',callback:'https://app.example/api/auth/callback/onelink?state=server-state',timestamp:123456,state:'server-state'};
async function decryptAuthorizePayload(directLogin = false) {
  const url = new URL(await buildOnelinkAuthorizeUrl({authorizeUrl:'https://scenic.wanlian.cloud/authorize',allowedOrigin:'https://scenic.wanlian.cloud',payload,keyString,directLogin}));
  const [iv,tag,cipher]=url.searchParams.get('enc').split(':').map(v=>Buffer.from(v,'base64'));
  assert.equal(iv.length,12); assert.equal(tag.length,16);
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(keyString),'AES-GCM',false,['decrypt']);
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,Buffer.concat([cipher,tag]));
  return JSON.parse(new TextDecoder().decode(plain));
}
test('保留后端字段，并在直登模式加入公共登录字段和完整权限范围', async () => {
  assert.deepEqual(await decryptAuthorizePayload(true), {
    ...payload,
    clientType:'web',
    clientName:'miioo',
    name:'miioo',
    authScopes:{profile:true,phone:true,realName:false},
    loginMode:'direct',
  });
});
test('关闭直登模式时不发送 loginMode', async () => {
  const decrypted = await decryptAuthorizePayload();
  assert.deepEqual(decrypted.authScopes,{profile:true,phone:true,realName:false});
  assert.equal(Object.hasOwn(decrypted,'loginMode'),false);
});
test('不再自动补齐或截取密钥', async()=>{
  for (const key of ['', 'short', 'x'.repeat(33)]) await assert.rejects(encryptOnelinkPayload(payload,key));
});
test('拒绝错误授权来源与回调状态', async()=>{
  for(const override of [{authorizeUrl:'https://other.example/authorize'},{payload:{...payload,state:'wrong'}},{payload:{...payload,callback:'https://app.example/callback'}}]) {
    await assert.rejects(buildOnelinkAuthorizeUrl({authorizeUrl:'https://scenic.wanlian.cloud/authorize',allowedOrigin:'https://scenic.wanlian.cloud',payload,keyString,...override}));
  }
});
for(const status of ['continue',...Object.keys(CALLBACK_MESSAGES),'unknown']) test('回调状态 '+status,()=>{
  let cleared=false;
  const result=captureOnelinkCallback({location:{pathname:'/onelink/callback',href:'https://app.example/onelink/callback?status='+status},history:{replaceState(){cleared=true;}}});
  assert.ok(cleared);
  if(status==='continue') assert.equal(result.status,status); else assert.ok(result.error);
});
test('拒绝重复状态和旧凭证回调，清理地址',()=>{
 for(const query of ['status=continue&status=continue','status=continue&access_token=secret','']) {
  const result=captureOnelinkCallback({location:{pathname:'/onelink/callback',href:'https://app.example/onelink/callback?'+query},history:{replaceState(){}}});
  assert.ok(result.error);
 }
 assert.equal(captureOnelinkCallback({location:{pathname:'/'}}),null);
});
