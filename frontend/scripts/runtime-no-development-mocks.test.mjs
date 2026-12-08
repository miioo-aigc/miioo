import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
test('运行源码不再引用开发模拟入口或开关', () => {
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      if (entry.name === 'ref') continue;
      const target = path.join(directory, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (/\.(js|jsx)$/.test(entry.name) && !entry.name.includes('.test.')) {
        assert.doesNotMatch(readFileSync(target, 'utf8'), /CanvasDevelopment|CanvasAssetLibraryDevelopment|assetManagementDevelopment|ProjectOverviewDevelopment|CustomVoicePreview|CreationConversationPreviewFixtures|CreationSubmissionPreview|VITE_USE_MOCK|VITE_\w*MOCK|VITE_CUSTOM_VOICE_PREVIEW|preview-custom-voice-/u, target);
      }
    }
  };
  walk(path.join(root, 'src'));
});
test('专用开发模拟文件和音色预览模式已移除', () => {
  for (const name of ['CanvasDevelopment', 'CanvasAssetLibraryDevelopment', 'CustomVoicePreview', 'ProjectOverviewDevelopment', 'assetManagementDevelopmentApi', 'assetManagementDevelopmentMock', 'AssetEditConversationPreview', 'CreationConversationPreviewFixtures', 'CreationSubmissionPreviewTransport', 'CreationSubmissionPreviewControls']) {
    assert.equal(existsSync(path.join(root, 'src/api', name + '.js')), false, name);
    assert.equal(existsSync(path.join(root, 'src/components/creation', name + '.js')), false, name);
    assert.equal(existsSync(path.join(root, 'src/components/home', name + '.js')), false, name);
    assert.equal(existsSync(path.join(root, 'src/pages', name + '.jsx')), false, name);
  }
  assert.equal(existsSync(path.join(root, '.env.voice-preview')), false);
  assert.equal(existsSync(path.join(root, 'public/preview')), false);
});
