import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { canvasLibraryVisiblePage } from '../src/api/CanvasLibraryPresetFolders.js';
import { canvasLibraryAudioUrl, canvasLibraryDeletionInvalidatesCollection, canvasLibraryDeletionNavigation, canvasLibraryRemoveItems, canvasLibrarySelectLoaded, canvasLibraryToggleSelection } from '../src/components/assets/CanvasLibraryItems.js';

test('画布资产侧栏使用仅画布集合接口，不读取混合项目集合', () => {
  const api = readFileSync(new URL('../src/api/CanvasAssetLibrary.js', import.meta.url), 'utf8');
  const hook = readFileSync(new URL('../src/components/assets/UseCanvasCollections.js', import.meta.url), 'utf8');
  assert.match(api, /\/api\/canvas-assets/);
  assert.match(api, /canvasCollections/);
  assert.match(hook, /api\.canvasCollections\(\{ limit: 60 \}/);
  assert.match(hook, /api\.canvasCollections\(\{ cursor: page\.next_cursor/);
  assert.match(hook, /api\.canvasCollections\(\{ cursor: state\.cursor/);
  assert.doesNotMatch(hook, /api\.collections\(/);
});

test('目录全选只覆盖已加载条目，逐项取消不会改变其余选择', () => {
  const loaded = [{ type: 'folder', id: 'folder-a' }, { type: 'entry', id: 'image-a' }, { type: 'entry', id: 'audio-a' }];
  const selected = canvasLibrarySelectLoaded(loaded);
  const remaining = canvasLibraryToggleSelection(selected, 'folder:folder-a');
  assert.deepEqual([...remaining], ['entry:image-a', 'entry:audio-a']);
  assert.equal(selected.size, 3);
  loaded.push({ type: 'entry', id: 'next-page' });
  assert.equal(remaining.has('entry:next-page'), false);
  assert.equal(canvasLibrarySelectLoaded(loaded).size, 4);
  assert.equal(canvasLibraryToggleSelection(remaining, 'folder:folder-a').size, 3);
  assert.equal(canvasLibrarySelectLoaded(loaded, false).size, 0);
  assert.deepEqual([...canvasLibrarySelectLoaded([{ type: 'entry', id: 'inside-folder' }])], ['entry:inside-folder']);
});

test('音频播放兼容原件、来源及预览地址，空白地址继续回退', () => {
  for (const field of ['original_url', 'originalUrl', 'audio_url', 'audioUrl', 'url', 'file_url', 'fileUrl', 'source_url', 'sourceUrl', 'preview_url', 'previewUrl']) {
    assert.equal(canvasLibraryAudioUrl({ [field]: ' /audio.mp3 ' }), '/audio.mp3');
  }
  assert.equal(canvasLibraryAudioUrl({ original_url: '  ', file_url: null, preview_url: '/preview.mp3' }), '/preview.mp3');
  assert.equal(canvasLibraryAudioUrl({ original_url: '/original.mp3', preview_url: '/preview.mp3' }), '/original.mp3');
  assert.equal(canvasLibraryAudioUrl(), '');
});

test('资产库不提供手动添加素材或引用入口', () => {
  const contents = readFileSync(new URL('../src/components/assets/CanvasLibraryContents.jsx', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../src/api/CanvasAssetLibrary.js', import.meta.url), 'utf8');
  assert.doesNotMatch(contents, /本地上传|上传素材|type="file"|api\.upload/);
  assert.doesNotMatch(contents, /添加素材|添加引用|onReference|AssetPickerModal|CanvasLibrarySourceDialog/);
  assert.doesNotMatch(contents, /api\.references/);
  assert.doesNotMatch(api, /async upload\(|\/uploads/);
});

test('删除命中当前目录时回到最近有效祖先，删除子项时保留当前目录', () => {
  const root = { id: 'root', name: '项目' };
  const parent = { id: 'parent', name: '父目录' };
  const current = { id: 'current', name: '当前目录', ancestors: [root, parent] };
  const folderItem = (id) => ({ type: 'folder', id });

  assert.deepEqual(
    canvasLibraryDeletionNavigation(current, current.id, root.id, [folderItem(current.id)]),
    { pathAffected: true, destinationId: parent.id },
  );
  assert.deepEqual(
    canvasLibraryDeletionNavigation(current, current.id, root.id, [folderItem(parent.id)]),
    { pathAffected: true, destinationId: root.id },
  );
  assert.deepEqual(
    canvasLibraryDeletionNavigation(current, current.id, root.id, [folderItem(root.id)]),
    { pathAffected: true, destinationId: null },
  );
  assert.deepEqual(
    canvasLibraryDeletionNavigation(current, current.id, root.id, [folderItem('sibling')]),
    { pathAffected: false, destinationId: null },
  );
  assert.deepEqual(
    canvasLibraryDeletionNavigation(current, current.id, root.id, [{ type: 'entry', id: 'image' }]),
    { pathAffected: false, destinationId: null },
  );
});

test('删除普通素材或子文件夹时只移除已提交条目', () => {
  const loaded = [
    { type: 'folder', id: 'folder-a' },
    { type: 'entry', id: 'image-a' },
    { type: 'entry', id: 'audio-a' },
  ];
  assert.deepEqual(
    canvasLibraryRemoveItems(loaded, [{ type: 'folder', id: 'folder-a' }, { type: 'entry', id: 'image-a' }]),
    [{ type: 'entry', id: 'audio-a' }],
  );
  assert.equal(canvasLibraryRemoveItems(loaded, []), loaded);
});

test('只有集合删除失败才允许移除当前画布，普通素材删除失败保留当前选择', () => {
  const collectionNotFound = { code: 'COLLECTION_NOT_FOUND' };
  assert.equal(canvasLibraryDeletionInvalidatesCollection(collectionNotFound, [{ type: 'entry', id: 'image' }]), false);
  assert.equal(canvasLibraryDeletionInvalidatesCollection(collectionNotFound, [{ type: 'folder', id: 'folder' }]), false);
  assert.equal(canvasLibraryDeletionInvalidatesCollection(collectionNotFound, [{ type: 'collection', id: 'canvas' }]), true);
  assert.equal(canvasLibraryDeletionInvalidatesCollection({ code: 'ASSET_UNAVAILABLE' }, [{ type: 'collection', id: 'canvas' }]), false);
});

test('删除提交关闭自动重载，成功后就地移除或按删除范围导航', () => {
  const contents = readFileSync(new URL('../src/components/assets/CanvasLibraryContents.jsx', import.meta.url), 'utf8');
  assert.match(contents, /api\.commit\(\{ preview_token: target\.preview_token \}\)/);
  assert.match(contents, /\}, \{ reload: false \}\);/);
  assert.match(contents, /canvasLibraryDeletionNavigation\(folder, parentId/);
  assert.match(contents, /if \(!next\.pathAffected\) \{ removeItems\(target\.selection\); return; \}/);
  assert.match(contents, /canvasLibraryDeletionInvalidatesCollection\(commitError, target\.selection\)/);
  assert.match(contents, /onCollectionUnavailable\?\.\(collection\.id\)/);
  assert.match(contents, /if \(next\.destinationId\) navigate\(next\.destinationId\)/);
});
