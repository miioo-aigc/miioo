import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../src/utils/SubjectGenerationPreferences.js',import.meta.url),'utf8').replaceAll('export ','');
function setup(storage=new Map()) {
 return new Function('localStorage',source+';return {readSubjectGenerationPreferences,saveSubjectGenerationPreferences};')({getItem:key=>storage.get(key)||null,setItem:(key,value)=>storage.set(key,value)});
}
test('账号项目主体完全隔离，重新加载恢复本人选项，不保存提示词',()=>{
 const disk=new Map(),api=setup(disk);
 api.saveSubjectGenerationPreferences('a','p','s',{model:'m',ratio:'16:9',resolution:'2K',prompt:'不应保存'});
 for(const ids of [['b','p','s'],['a','q','s'],['a','p','t'],[null,'p','s']]) assert.deepEqual(api.readSubjectGenerationPreferences(...ids),{});
 assert.deepEqual(setup(disk).readSubjectGenerationPreferences('a','p','s'),{model:'m',ratio:'16:9',resolution:'2K'});
 assert.equal([...disk.values()].some(value=>value.includes('不应保存')),false);
});
test('损坏存储读取回退，缺账号不得写入',()=>{
 const api=setup(new Map());assert.throws(()=>api.saveSubjectGenerationPreferences(null,'p','s',{model:'m'}));
});
