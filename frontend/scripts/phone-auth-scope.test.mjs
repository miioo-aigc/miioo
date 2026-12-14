// 手机登录 UI 防连点与关闭后迟到反馈隔离；API 回归见 cookie-session-contract。
import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const ui = readFileSync('src/components/LoginModal.jsx', 'utf8');
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function extract(name, result) {
  const start = ui.indexOf('function ' + name + '(');
  return ui.slice(start, ui.indexOf('\n  return (', start)) + '\nreturn ' + result + ';\n}';
}
for (const outcome of ['成功', '失败']) for (const cancel of [false, true]) test('手机登录：'+outcome+'，取消='+cancel, async () => {
  let resolve, reject; const promise = new Promise((a,b) => {resolve=a; reject=b;});
  let successes=0, errors=0; const effects=[]; const cancelRef={current:null};
  const values=[false,'13800000000','123456',true,false,false,false];
  const fn=new Function('useRef','useState','useEffect','getAuthSessionGeneration','loginWithPhone',extract('PhoneLoginView','handleLogin')+'\nreturn PhoneLoginView;')(v=>({current:v}),()=>[values.shift(),()=>{}],f=>effects.push(f),()=>1,()=>promise);
  const submit=fn({cancelRef,onLogin:()=>successes++,onShowToast:()=>errors++});
  const cleanups=effects.map(f=>f()); const request=submit();
  if(cancel) cancelRef.current();
  if(outcome==='成功') resolve({status:true}); else reject(new Error('测试错误'));
  await request;
  assert.equal(successes,!cancel&&outcome==='成功'?1:0);
  assert.equal(errors,!cancel&&outcome==='失败'?1:0);
  cleanups.forEach(f=>f?.());
});
for (const cancel of [false,true]) test('短信防连点与卸载隔离：'+cancel,async()=>{
  const pending=deferred(); let sends=0; const effects=[]; const changes=[];
  const fn=new Function('useRef','useState','useEffect','getAuthSessionGeneration','sendVerificationCode',extract('SendCodeButton','handleClick')+'\nreturn SendCodeButton;')(v=>({current:v}),v=>[v,x=>changes.push(x)],f=>effects.push(f),()=>1,()=>{sends++;return pending.promise;});
  const click=fn({phone:'测试号码',disabled:false,isCurrent:()=>true});
  const cleanups=effects.map(f=>f()); const first=click(); const second=click();
  assert.equal(sends,1); if(cancel) cleanups.forEach(f=>f?.());
  pending.resolve({}); await Promise.all([first,second]);
  assert.equal(changes.includes(60),!cancel);
});
