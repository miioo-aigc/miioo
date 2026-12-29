import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { usesFirstFrameRatio } from '../src/utils/videoModelCapabilities.js';
const source = readFileSync(new URL('../src/api/CanvasMediaExecution.js', import.meta.url), 'utf8');
const build = new Function('usesFirstFrameRatio','apiListModels','requestJson', source.slice(source.indexOf('const pick'),source.indexOf('function wait(')).replaceAll('export ', '') + ';return {resolveCanvasRoute,executionInput}').bind(null, usesFirstFrameRatio);
const modelRef = 'onelink:model:11111111-1111-4111-8111-111111111111';
for (const mode of ['text_to_video','first_frame','start_end','full','audio']) {
  test('画布提交：' + mode, async () => {
    const type = mode === 'audio' ? 'audio' : 'video';
    const api = build(async ({category}) => {
      assert.equal(category,type === 'audio' ? 'voice' : 'video');
      return [{model_id:'route',modelRef}];
    },async path => {
      assert.equal(type,'video');
      assert.ok(path.endsWith(encodeURIComponent(modelRef)));
      return {modelRef,capabilitiesVersion:'version-2'};
    });
    const plan = await api.resolveCanvasRoute({model:'route', prompt:'正文', generationMode:mode,
      params:{duration:'5',ratio:'16:9',generateAudio:false,voiceRef:'voice-ref',voiceId:'display',speed:1,pitch:0}},type,null,()=>{});
    const body = api.executionInput(plan,type,3,0);
    assert.equal(body.modelRef,modelRef);
    if (type === 'audio') assert.deepEqual(body.parameters,{voiceRef:'voice-ref',text:'正文',parameters:{speed:1,pitch:0}});
    else {
      assert.equal(body.expectedCapabilitiesVersion,'version-2');
      assert.deepEqual(JSON.parse(JSON.stringify(body.parameters)),{prompt:'正文',mode,durationSeconds:5,ratio:'16:9',generateAudio:false});
    }
  });
}
test('同名路由拒绝误投',async()=>{
  const item={model_id:'same',modelRef};
  const api=build(async()=>[item,{...item,modelRef:'other'}],assert.fail);
  await assert.rejects(api.resolveCanvasRoute({model:'same'},'video',null,()=>{}),/同名/);
});
