import test from 'node:test';
import assert from 'node:assert/strict';
import { canvasDropSource } from '../src/components/canvas/CanvasFileDrop.js';
import { readCanvasFolder } from '../src/components/canvas/CanvasArchive.js';

test('仅接管画布文件，不影响普通素材拖放', () => {
  const zip = new File([], '作品.miioo.zip');
  assert.equal(canvasDropSource({ files: [zip] })(), zip);
  assert.equal(canvasDropSource({ files: [new File([], '图片.png')] }), null);
  assert.throws(canvasDropSource({ files: [zip, zip] }), /每次/);
});

test('拖入目录分批读取清单和素材', async () => {
  const file = name => ({ name, isFile: true, file: done => done(new File(['内容'], name)) });
  const folder = (name, ...items) => ({ name, isDirectory: true, createReader: () => ({
    readEntries: done => done(items.splice(0, 1)),
  }) });
  const root = folder('作品', file('canvas.json'), folder('media', file('media-1.png')));
  const source = canvasDropSource({ items: [{ kind: 'file', webkitGetAsEntry: () => root }] });
  const archive = await readCanvasFolder(await source());
  assert.equal(archive.text, '内容');
  assert.equal(await archive.media('media-1', 'image/png').text(), '内容');
});
