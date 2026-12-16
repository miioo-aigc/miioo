import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createTestViteServer } from './lib/create-test-vite-server.mjs';
import { compositionSourceRequirements, inspectCompositionSourceWindows, compositionSourceIssueMessage } from '../src/utils/CompositionSourceWindows.js';
import { budgetedCompositionFetch, probeCompositionMedia } from '../src/utils/CompositionMediaProbe.js';
const server = await createTestViteServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
after(() => server.close());
const { readCompositionSourceRanges } = await server.ssrLoadModule('/src/api/CompositionSourcePreflight.js');

test('分离原声独立核对音频流，旧片段不截短、不自动改成源末尾', () => {
  const timeline = [
    { kind:'video', assetId:'same', hasAudio:false, track:0, startSeconds:0, sourceStartSeconds:0, durationSeconds:6.08, speed:1 },
    { kind:'audio', assetId:'same', track:0, startSeconds:0, sourceStartSeconds:0, durationSeconds:6.08, speed:1 },
  ];
  const original = structuredClone(timeline);
  const requirements = compositionSourceRequirements(timeline);
  const result = inspectCompositionSourceWindows(requirements, [{ assetId:'same', video:{start:0,end:6.08}, audio:{start:0,end:6} }]);
  assert.equal(result.issues.length, 1);
  assert.equal(result.issues[0].index, 2); assert.equal(result.issues[0].kind, 'audio');
  assert.equal(result.issues[0].requestedEnd, 6.08); assert.equal(result.issues[0].actualEnd, 6);
  assert.match(compositionSourceIssueMessage(result.issues[0]), /时间线第2项/);
  assert.deepEqual(timeline, original);
});
test('完整音频按实际末尾，固定区间按倍速，缺音轨与未核实明确区分', () => {
  const fixed = { assetId:'a', kind:'audio', index:1, start:1, duration:3, speed:2 };
  const measured = [{ assetId:'a', audio:{start:0,end:6} }];
  assert.equal(inspectCompositionSourceWindows([fixed], measured).issues[0].requestedEnd, 7);
  assert.equal(inspectCompositionSourceWindows([{...fixed,useSourceEnd:true}], measured).issues.length, 0);
  assert.equal(inspectCompositionSourceWindows([fixed], [{assetId:'a',audio:null}]).issues[0].reason, 'missing_stream');
  assert.equal(inspectCompositionSourceWindows([fixed], [{assetId:'a',unverified:true}]).unverified.length, 1);
  assert.equal(inspectCompositionSourceWindows([{...fixed,start:0,duration:6.02,speed:1}], measured).issues.length, 0);
  assert.equal(inspectCompositionSourceWindows([{...fixed,start:0,duration:6.02,speed:1}], measured).unverified.length, 1);
});
test('真实反馈中的38.33毫秒视频尾差保留完整证据，不能被当作检查通过', () => {
  const assetId = 'd9557410-3547-48d5-a2d0-98c6fae2b8bb';
  const requirements = [
    { assetId, kind: 'video', index: 1, start: 0, duration: 6.08, speed: 1, useSourceEnd: false },
    { assetId, kind: 'audio', index: 7, start: 0, duration: 6.08, speed: 1, useSourceEnd: false },
  ];
  const before = structuredClone(requirements);
  const result = inspectCompositionSourceWindows(requirements, [{ assetId,
    video: { start: 0, end: 6.041666666666667 }, audio: { start: 0, end: 6.08 } }]);
  assert.equal(result.issues.length, 0);
  assert.equal(result.unverified.length, 1);
  const mismatch = result.unverified[0];
  assert.equal(mismatch.reason, 'stream_end_difference');
  assert.equal(mismatch.actualEnd, 6.041666666666667);
  assert.equal(mismatch.requestedEnd, 6.08);
  assert.ok(Math.abs(mismatch.overrunSeconds - 0.038333333333333) < 0.000000001);
  // 对应后端mediaWindowFits的末尾容差为2微秒：这组窗口不满足规则。
  assert.ok(mismatch.requestedEnd > mismatch.actualEnd + 0.000002);
  assert.deepEqual(requirements, before);
});
test('隐藏片段及轨道不检查；静音片段仍按后端规则核对源流', () => {
  const item = { kind:'audio', assetId:'a', track:0, durationSeconds:2 };
  assert.deepEqual(compositionSourceRequirements([{...item,hidden:true}]), []);
  assert.deepEqual(compositionSourceRequirements([item], [{kind:'audio',index:0,hidden:true}]), []);
  assert.equal(compositionSourceRequirements([{...item,muted:true}]).length, 1);
});
test('跨原件共用读取上限，超限取消读取，不附加Cookie', async () => {
  const options = [], cancelled = [];
  const fetchFile = async (url, init) => {
    options.push(init); let sent = false;
    return new Response(new ReadableStream({
      pull(controller) { if (!sent) { sent = true; controller.enqueue(new Uint8Array(4)); } },
      cancel() { cancelled.push(url); },
    }));
  };
  const read = budgetedCompositionFetch(fetchFile, 6);
  const first = await read('first'); const reader = first.body.getReader();
  assert.equal((await reader.read()).value.length, 4); await reader.cancel();
  const second = await read('second');
  await assert.rejects(second.arrayBuffer(), /上限/);
  assert.ok(cancelled.includes('second'));
  assert.ok(options.every(init => init.credentials === 'omit'));
  await assert.rejects(read('third'), /上限/);
});
test('Worker超时保留已核实的部分，取消即终止，不泄露签名地址到结果', async () => {
  let terminated = 0;
  const worker = {
    terminate() { terminated++; },
    postMessage() { this.onmessage({data:{measurements:[{assetId:'a',audio:{start:0,end:0.24}}]}}); },
  };
  const partial = await readCompositionSourceRanges([{assetId:'a',url:'https://signed.test'}], {timeoutMs:10,createWorker:()=>worker});
  assert.equal(terminated, 1); assert.equal(partial.length, 1);
  assert.ok(!JSON.stringify(partial).includes('signed'));
  const controller = new AbortController();
  const pending = readCompositionSourceRanges([{assetId:'a',url:'https://signed.test'}], {signal:controller.signal,createWorker:()=>worker});
  controller.abort(); await assert.rejects(pending, {name:'AbortError'});
  assert.equal(terminated, 2);
});
test('核验已保存的同一修订：源区间错误明确指出片段，不写草稿或提交任务', async () => {
  const source = readFileSync(new URL('../src/api/CompositionSourcePreflight.js', import.meta.url), 'utf8');
  const runtime = source.slice(source.indexOf('export async function checkCompositionSourcePreflight')).replace('export ', '');
  const draft = {id:'c',projectId:'p',revision:53,timeline:[{kind:'audio',track:0,assetId:'a',sourceStartSeconds:0,durationSeconds:6.08}],trackSettings:[]};
  const before = structuredClone(draft), calls = [];
  let measured = [{assetId:'a',audio:{start:0,end:6}}];
  const run = new Function('getAuthSessionGeneration','getAuthRequestSignal','requestJson','assertAuthSessionGeneration',
    'compositionSourceRequirements','apiResolveMediaAssets','toVideoMediaUrl','readCompositionSourceRanges',
    'inspectCompositionSourceWindows','compositionSourceIssueMessage','console',runtime+';return checkCompositionSourcePreflight;')(
    ()=>1,()=>new AbortController().signal,async (path,options)=>{calls.push([path,options.method]);return draft;},()=>{},
    compositionSourceRequirements,async()=>({assets:[{assetId:'a',available:true,originalUrl:'https://private.test'}]}),value=>value,async()=>measured,
    inspectCompositionSourceWindows,compositionSourceIssueMessage,{info:()=>{}});
  await assert.rejects(run('p','c',53),error=>error.code==='COMPOSITION_SOURCE_WINDOW' && error.issues[0].index===1);
  assert.deepEqual(draft,before);
  assert.deepEqual(calls,[['/api/v1/drama-compositions/c',undefined]]);
  measured = [{assetId:'a',unverified:true}];
  await run('p','c',53); // 无法读原件时不能冒充原件损坏。
  await assert.rejects(run('p','c',54),error=>error.code==='COMPOSITION_REVISION_CHANGED');
});
test('真实MP4的AAC编码预留时间不误判；可区分1秒视频与0.7秒音频', async t => {
  try { execFileSync('ffmpeg', ['-version'], {stdio:'ignore'}); execFileSync('ffprobe', ['-version'], {stdio:'ignore'}); }
  catch { t.skip('本机没有FFmpeg，保留其他源区间测试'); return; }
  const directory = mkdtempSync(join(tmpdir(), 'miioo-window-'));
  try {
    const path = join(directory, 'sample.mp4');
    execFileSync('ffmpeg', ['-hide_banner','-loglevel','error','-y','-f','lavfi','-i','color=c=black:s=32x32:r=25:d=1',
      '-f','lavfi','-i','sine=frequency=220:duration=0.7:sample_rate=48000','-map','0:v','-map','1:a',
      '-c:v','libx264','-bf','0','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart',path]);
    const expected = JSON.parse(execFileSync('ffprobe', ['-v','error','-show_entries','stream=codec_type,start_time,duration','-of','json',path], {encoding:'utf8'}));
    const bytes = readFileSync(path);
    const fileRead = async (_url, options) => {
      const range = /bytes=(\d+)-(\d*)/.exec(new Headers(options?.headers).get('range') || '');
      const start = range ? Number(range[1]) : 0;
      const end = range?.[2] ? Math.min(bytes.length - 1, Number(range[2])) : bytes.length - 1;
      return new Response(bytes.subarray(start,end+1), {status:range?206:200,headers:{
        'Content-Type':'video/mp4','Content-Length':String(end-start+1),
        ...(range?{'Content-Range':'bytes '+start+'-'+end+'/'+bytes.length}:{}),
      }});
    };
    const result = await probeCompositionMedia('https://source.test/sample.mp4',budgetedCompositionFetch(fileRead));
    assert.notEqual(result.unverified, true);
    for (const kind of ['video','audio']) {
      const stream = expected.streams.find(item=>item.codec_type===kind);
      assert.ok(Math.abs(result[kind].end - (Number(stream.start_time)+Number(stream.duration))) < 0.000002);
    }
    const report = inspectCompositionSourceWindows([{assetId:'a',kind:'audio',index:1,start:0,duration:1,speed:1}], [{assetId:'a',...result}]);
    assert.equal(report.issues[0].reason, 'source_window');
    assert.equal(result.audio.start, 0);
  } finally { rmSync(directory, {recursive:true,force:true}); }
});
