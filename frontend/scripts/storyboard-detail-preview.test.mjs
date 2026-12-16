import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/hooks/useCandidatePreviewSource.js', import.meta.url), 'utf8');
function harness(request) {
  const states = []; const refs = []; const effects = [];
  let slot = 0; let refSlot = 0;
  const useState = initial => { const i = slot++; if (!(i in states)) states[i] = initial; return [states[i], value => { states[i] = typeof value === 'function' ? value(states[i]) : value; }]; };
  const useRef = initial => { const i = refSlot++; return refs[i] ||= { current: initial }; };
  const body = source.slice(source.indexOf('export default function')).replace('export default ', '');
  const hook = new Function('useState','useRef','useEffect','useCallback','apiResolveMediaAssets','getAuthSessionGeneration','assertAuthSessionGeneration', body + ';return useCandidatePreviewSource;')(useState,useRef,fn=>effects.push(fn),fn=>fn,request,()=>1,()=>{});
  return { render(candidate) { slot = 0; refSlot = 0; return hook('project', candidate); }, start() { return effects.shift()(); }, states };
}
const candidate = { id:'c', assetId:'a', url:'/expired', is_finalized:false };
test('旧地址不用于详情首请求，授权后采用原件且不覆盖新定稿状态', async () => {
  const h = harness(async () => ({ assets:[{assetId:'a', available:true, originalUrl:'/fresh'}] }));
  assert.equal(h.render(candidate).media.url,''); h.start();
  await new Promise(resolve => setImmediate(resolve));
  const result=h.render({...candidate,is_finalized:true});
  assert.equal(result.media.url,'/fresh');
  assert.equal(result.media.is_finalized,true);
  assert.equal(h.render({...candidate,id:'other',assetId:'other'}).media.url,'');
});
test('关闭后迟到授权不回写，自动恢复至多两次', async () => {
  let complete;
  const h=harness(()=>new Promise(resolve=>{complete=resolve;}));
  const first=h.render(candidate); h.start()();
  complete({assets:[{assetId:'a',available:true,originalUrl:'/late'}]});
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(h.render(candidate).media.url,'');
  first.retry(); first.retry(); first.retry();
  assert.equal(h.states[1],2);
});
