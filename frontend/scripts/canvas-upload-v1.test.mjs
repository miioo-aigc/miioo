import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const source=readFileSync(new URL('../src/api/canvasAssets.js',import.meta.url),'utf8').replace(/^import .*;$/gm,'').replaceAll('export ','');
const id='12345678-1234-4321-8123-123456789abc';
function fixture(upload) {
  let generation=1;
  const read=runInNewContext(source+'\nuploadCanvasAsset',{getAuthSessionGeneration:()=>generation,DOMException,
    apiUploadMediaAsset:upload,isManagedImageUrl:url=>typeof url==='string'&&url.startsWith('https://')});
  return {read,leave:()=>generation++};
}
for(const type of ['image','video','audio'])test(type+'：只传文件与取消信号，使用正式原件编号',async()=>{
  const file={name:'本地素材',type:type+'/test'};const {signal}=new AbortController();
  const f=fixture(async (input,options)=>{assert.equal(input,file);assert.equal(options.signal,signal);assert.deepEqual(Object.keys(options),['signal']);return {assetId:id,status:'ready',contentType:file.type,downloadUrl:'https://example.test/source',playbackUrl:'https://example.test/play'};});
  const item=await f.read(file,type,{projectId:id,signal});assert.equal(item.asset_id,id);assert.equal(item.previewUrl,'https://example.test/play');assert.equal(item.asset_type,type);
});
test('账号切换后不回填，未确认原件和错误媒体类型不保存',async()=>{
 const f=fixture(async()=>{f.leave();return {assetId:id,url:'https://example.test'};});await assert.rejects(f.read({},'image'),{name:'AbortError'});
 for(const data of [{status:'pending'},{contentType:'video/mp4'},{assetId:'invalid'}])await assert.rejects(fixture(async()=>({assetId:id,url:'https://example.test',...data})).read({},'image'));
});
