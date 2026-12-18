import assert from 'node:assert/strict';
import test from 'node:test';
import { getImportedCanvasPath, importAssetsToNewCanvas, NEW_CANVAS_PROJECT_NAME } from './assetCanvasImport.js';

function createTab() {
  return {
    closed: false,
    location: {
      path: '',
      replace(path) {
        this.path = path;
      },
    },
    close() {
      this.closed = true;
    },
  };
}

test('同步创建完成后在新标签页打开项目和首张画布', async () => {
  const tab = createTab();
  const calls = [];
  const api = {
    canvas: {
      importProject: async (payload) => {
        calls.push(payload);
        return { project_id: 'project/1', canvas_id: 'canvas 2' };
      },
    },
    operations: { get: async () => assert.fail('同步完成不应轮询操作') },
  };

  const result = await importAssetsToNewCanvas({
    api,
    resources: [{ resource_type: 'generation_history', resource_id: 'history-1' }],
    openTab: () => tab,
  });

  assert.deepEqual(calls, [{
    projectName: NEW_CANVAS_PROJECT_NAME,
    items: [{ resource_type: 'generation_history', resource_id: 'history-1' }],
  }]);
  assert.equal(tab.location.path, '/workspace/canvas/canvas%202?project_id=project%2F1&centerImport=1');
  assert.equal(result.path, tab.location.path);
});

test('异步创建完成后使用操作终态打开画布', async () => {
  const tab = createTab();
  const api = {
    canvas: { importProject: async () => ({ operation_id: 'operation-1' }) },
    operations: {
      get: async () => ({
        state: 'succeeded',
        result: { project_id: 'project-2', canvas_id: 'canvas-3' },
      }),
    },
  };

  await importAssetsToNewCanvas({ api, resources: [], openTab: () => tab });

  assert.equal(tab.location.path, '/workspace/canvas/canvas-3?project_id=project-2&centerImport=1');
  assert.equal(tab.closed, false);
});

test('创建失败或缺少编号时关闭预开标签页并保留错误', async () => {
  const failedTab = createTab();
  await assert.rejects(
    importAssetsToNewCanvas({
      api: {
        canvas: { importProject: async () => { throw new Error('创建失败'); } },
      },
      resources: [],
      openTab: () => failedTab,
    }),
    /创建失败/,
  );
  assert.equal(failedTab.closed, true);

  const incompleteTab = createTab();
  await assert.rejects(
    importAssetsToNewCanvas({
      api: {
        canvas: { importProject: async () => ({ project_id: 'project-only' }) },
      },
      resources: [],
      openTab: () => incompleteTab,
    }),
    /未返回项目编号或画布编号/,
  );
  assert.equal(incompleteTab.closed, true);
});

test('浏览器阻止新标签页时不发起创建请求', async () => {
  let requested = false;
  await assert.rejects(
    importAssetsToNewCanvas({
      api: {
        canvas: { importProject: async () => { requested = true; } },
      },
      resources: [],
      openTab: () => null,
    }),
    /浏览器阻止了新标签页/,
  );
  assert.equal(requested, false);
  assert.throws(
    () => getImportedCanvasPath({ project_id: 'project-only' }),
    /未返回项目编号或画布编号/,
  );
});
