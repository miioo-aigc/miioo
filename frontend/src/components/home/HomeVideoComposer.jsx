import { HOME_PREVIEW_MODELS } from './HomePreviewModels';
import { useState } from 'react';
import CreationScopedComposer from '../creation/CreationScopedComposer';
import { showGlobalToast } from '../../stores/toastStore';

/** 首页复用创作输入框；提交快照和草稿作用域由首页交给创作页。 */
export default function HomeVideoComposer({ ownerId, isLoggedIn, onLoginClick, onSubmit, apiConfigured, onConfigureApi }) {
  const [sessionKey] = useState(() => 'temporary:home:' + crypto.randomUUID());
  const [genType, setGenType] = useState('video');
  return (
    <section aria-label="视频创作" className="relative z-[2] mx-auto w-full max-w-[848px] px-[24px]">
      <CreationScopedComposer ownerId={ownerId ?? ('home-guest:' + sessionKey)} sessionKey={sessionKey} genType={genType}
        previewModels={!isLoggedIn || !apiConfigured ? HOME_PREVIEW_MODELS : null} preserveGuestDraft
        hideLoadingStatus appearClassName="home-comparison__input-rise"
        onBeforeGenerate={() => {
          if (!isLoggedIn) { onLoginClick(); return false; }
          if (!apiConfigured) { onConfigureApi(); return false; }
          return true;
        }}
        requirePrompt alwaysBrightSend width="100%" onGenTypeChange={setGenType} showToast={showGlobalToast} submissionMode
        onGenerate={(payload) => {
          if (!isLoggedIn) { onLoginClick(); return; }
          onSubmit({ id: crypto.randomUUID(), ownerId, sessionKey, payload });
        }} />
    </section>
  );
}
