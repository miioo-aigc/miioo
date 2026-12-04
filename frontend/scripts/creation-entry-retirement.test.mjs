import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
test('default entry always mounts conversation; legacy execution cannot be used as fallback', () => {
  const page = read('../src/pages/CreationPage.jsx');
  assert.match(page, /return <Suspense fallback={null}><CreationConversationPage/);
  assert.doesNotMatch(page, /LegacyCreationPage|apiCreateSession|useCreationGeneration|apiHideCreationHistory/);
  for (const file of ['CreationWorkspace.jsx','CreationResultState.jsx','CreationPageOverlays.jsx','useCreationGeneration.js']) {
    assert.equal(existsSync(new URL('../src/components/creation/' + file, import.meta.url)), false);
  }
});
test('asset history and common media/input consumers survive retirement', () => {
  assert.match(read('../src/components/assets/AssetsCreativePanel.jsx'), /apiListCreationImages/);
  assert.match(read('../src/components/creation/CreationScopedComposer.jsx'), /CreationInputCard/);
  assert.ok(read('../src/components/assets/AssetsTabs.jsx').includes('creation/CreationTabBar'));
  assert.match(read('../src/components/creation/CreationDubbingVoiceModal.jsx'), /CreationEmptyIcons/);
});
