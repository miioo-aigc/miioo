import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
for (const filename of ['NarrationCol.jsx','VoiceDubModal.jsx']) {
 const text=readFileSync(new URL('../src/components/storyboard/'+filename,import.meta.url),'utf8');
 const start=text.indexOf('function normalizeVoice(');
 const end=text.indexOf(String.fromCharCode(10)+'}',start)+2;
 const normalize=new Function(text.slice(start,end)+';return normalizeVoice;')();
 test(filename+'不把主体ID或台词ID当作音色编号',()=>{
   assert.equal(normalize({id:'subject-id',name:'角色'}),null);
   assert.equal(normalize({id:'line-id',lines:'台词',voice_id:null}),null);
   assert.equal(normalize({id:'subject-id',voice_id:'voice-ref'}).voice_id,'voice-ref');
   assert.equal(normalize({voiceRef:'stable',voice_id:'legacy'}).voice_id,'stable');
 });
}
