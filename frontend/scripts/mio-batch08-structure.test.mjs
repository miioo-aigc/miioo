import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
const source = readFileSync(new URL('../src/api/subject.js', import.meta.url), 'utf8').replace(/^import .*;$/gm, '').replaceAll('export ', '').replace('import.meta.env.VITE_API_BASE_URL', 'undefined');
function setup(workspace, extra = {}) {
  const writes = [];
  const env = { readScriptWorkspace: async () => workspace, runProjectWrite: async (_s, _i, execute) => execute({ requestId: 'stable' }, () => {}), invalidate() {}, K: { script: () => 's', projectOverview: () => 'o' }, requestJson: async (url, options) => { writes.push(['p', '/structure', { operations: options.body.operations }, { method: 'PATCH', baseRevision: options.body.baseRevision, requestId: undefined }]); return { revision: 12, structure: {} }; },
    writeScriptOperation: async (...args) => { writes.push(args); return { stage: 'published', revision: 12 }; },
    apiListModels: async () => [{ modelRef: 'ref', model_id: 'old', runnable: true, is_default: true }], ...extra };
  return { api: new Function(...Object.keys(env), source + ';return {apiPatchScriptStructure,apiPublishScriptStructure,apiConfirmScriptWorkspace,apiResplitScriptStructure,apiRegenerateScriptEpisode,normalizeScriptStructure};')(...Object.values(env)), writes };
}
const workspace = () => ({ revision: 11, structure: { revision: 4, data: { items: [{ itemId: 'a' }, { itemId: 'b' }] } } });
test('分集正文编辑映射闭集操作，提交工作区版本而非结构版本', async () => {
  const h = setup(workspace());
  await h.api.apiPatchScriptStructure('p', { expected_revision: 4, operations: [{ type: 'replace_field', target: 'episode_plots', field: 'content', value: '', item_id: 'b' }] });
  assert.deepEqual(h.writes[0], ['p', '/structure', { operations: [{ op: 'update', itemId: 'b', changes: { text: '' } }] }, { method: 'PATCH', baseRevision: 11, requestId: undefined }]);
  await assert.rejects(h.api.apiPatchScriptStructure('p', { expected_revision: 3, operations: [] }), { code: 'REVISION_CONFLICT' });
  assert.equal(h.writes.length, 1);
});
test('新增位置、删除及完整排序保持既有操作意图', async () => {
  const h = setup(workspace());
  await h.api.apiPatchScriptStructure('p', { expected_revision: 4, after_item_id: 'a', operations: [
    { type: 'add_item', target: 'episode_plots', value: { title: '新集', content: '正文' } },
    { type: 'delete_item', target: 'episode_plots', item_id: 'b' },
    { type: 'reorder_items', target: 'episode_plots', ordered_item_ids: ['b', 'a'] },
  ] });
  const ops = h.writes[0][2].operations;
  assert.equal(ops[0].index, 1); assert.equal(ops[0].item.text, '正文'); assert.ok(ops[0].item.itemId);
  assert.deepEqual(ops[1], { op: 'remove', itemId: 'b' }); assert.deepEqual(ops[2].itemIds, ['b', 'a']);
});
test('发布默认保护下游，接受同步工作区，不伪造任务', async () => {
  const h = setup(workspace());
  const result = await h.api.apiPublishScriptStructure('p', { expected_revision: 4 });
  assert.equal(result.stage, 'published'); assert.equal(result.task_id, undefined);
  assert.equal(h.writes[0][2].impactPolicy, 'preserve_downstream'); assert.equal(h.writes[0][3].baseRevision, 11);
});
test('确认、重分集、单集重写使用目录稳定模型引用及新路径', async () => {
  const h = setup(workspace());
  await h.api.apiConfirmScriptWorkspace('p', { model: 'old', expected_draft_revision: 11 });
  await h.api.apiResplitScriptStructure('p', { model: 'old', episode_count: '3' });
  await h.api.apiRegenerateScriptEpisode('p', 'item', { model: 'old' });
  assert.equal(h.writes[0][2].modelRef, 'ref'); assert.equal(h.writes[1][2].episodeCount, 3);
  assert.equal(h.writes[2][1], '/structure/items/item/regenerate');
});
test('结构展示兼容设计、名册、正文、要点及出场列表', () => {
  const h = setup(workspace());
  const value = h.api.normalizeScriptStructure({ revision: 4, data: { scriptDesign: { storySynopsis: '梗概' },
    subjects: [{ kind: 'character', name: '甲', description: '角色' }], items: [{ itemId: 'a', title: '第一集', text: '正文', keyPlotPoints: ['要点'], characters: ['甲'] }] } });
  assert.equal(value.scriptDesign.synopsis, '梗概'); assert.equal(value.subjects.characters[0].name, '甲');
  assert.equal(value.episodes[0].content, '正文'); assert.deepEqual(value.episodes[0].subjects.characters, ['甲']);
});
test('模型预算资格拒绝保留原始错误身份和状态，不伪装处理中', async () => {
  for (const code of ['MODEL_CONTEXT_WINDOW_REQUIRED', 'MODEL_CONTEXT_BUDGET_INSUFFICIENT']) {
    const original = Object.assign(new Error(code), { code, status: 409 });
    const h = setup(workspace(), { writeScriptOperation: async () => { throw original; } });
    await assert.rejects(h.api.apiConfirmScriptWorkspace('p', { model: 'old' }), error => {
      assert.equal(error, original); assert.equal(error.code, code); assert.equal(error.status, 409);
      assert.match(error.message, /上下文/); assert.doesNotMatch(error.message, /正在处理/); return true;
    });
  }
});
