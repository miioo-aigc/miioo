import test from "node:test";
import assert from "node:assert/strict";
import {findCandidateHistory, applyCandidateHistory} from "../src/utils/StoryboardGenerationDetail.js";
const candidate={id:"c",assetId:"a",mediaType:"video",outputIndex:0,taskId:"domain"};
const history={historyId:"h",assetId:"a",mediaType:"video",outputIndex:0,taskId:"native",completedAt:"2026-12-15T00:00:00Z",sourceSnapshot:{modelId:"model",parameters:{durationSeconds:6,generateAudio:false,imageAssetIds:["ref"]}}};
test("按资产、类型及原输出序号匹配，领域与原生任务编号不混用",()=>{
assert.equal(findCandidateHistory(candidate,[history]),history);
assert.equal(findCandidateHistory(candidate,[{...history,outputIndex:1}]),null);
assert.equal(findCandidateHistory(candidate,[history,{...history,historyId:"other"}]),null);
});
test("保留真实参数、关闭声音、授权参考图与完成时间",()=>{
const result=applyCandidateHistory(candidate,history,[{assetId:"ref",available:true,originalUrl:"/signed"}]);
assert.equal(result.metadata.gen_params.generate_audio,false);
assert.equal(result.metadata.gen_params.duration,6);
assert.equal(result.metadata.asset_bindings[0].url,"/signed");
assert.equal(result.created_at,history.completedAt);
});
test("无快照不伪造参数，无授权不展示图片，未匹配不改原候选",()=>{
assert.equal(applyCandidateHistory(candidate,null),candidate);
const result=applyCandidateHistory(candidate,{...history,sourceSnapshot:{episodeId:"e"}});
assert.deepEqual(result.metadata.gen_params,{});
assert.deepEqual(result.metadata.asset_bindings,[]);
assert.equal(applyCandidateHistory(candidate,history).metadata.asset_bindings.length,0);
});
