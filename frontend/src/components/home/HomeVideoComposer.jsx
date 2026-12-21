import { HOME_PREVIEW_MODELS, matchHomePreviewModel } from './HomePreviewModels';
import { useState } from 'react';
import CreationScopedComposer from '../creation/CreationScopedComposer';
import { showGlobalToast } from '../../stores/toastStore';

/** 首页复用创作输入框；提交快照和草稿作用域由首页交给创作页。 */
export default function HomeVideoComposer({ ownerId, isLoggedIn, onLoginClick, onSubmit, apiConfigured, onConfigureApi }) {
  const [sessionKey] = useState(() => 'temporary:home:' + crypto.randomUUID());
  const [genType, setGenType] = useState('video');
  const [dubbingParamsExpanded, setDubbingParamsExpanded] = useState(false);
  return (
    <section
      aria-label="视频创作"
      className="relative z-[2] mx-auto w-full max-w-[888px] px-[24px]"
      style={{ '--creation-selector-bg': 'rgba(29, 30, 30, 0.64)', '--creation-selector-blur': 'blur(12px)' }}
    >
      <CreationScopedComposer ownerId={ownerId ?? ('home-guest:' + sessionKey)} sessionKey={sessionKey} genType={genType}
        dubbingCharacterCountInActions
        dubbingParamsExpanded={dubbingParamsExpanded}
        onDubbingParamsExpandedChange={setDubbingParamsExpanded}
        previewModels={!isLoggedIn || !apiConfigured ? HOME_PREVIEW_MODELS[genType] : null} preserveGuestDraft
        matchPreviewModel={matchHomePreviewModel}
        hideLoadingStatus appearClassName="home-comparison__input-rise"
        onBeforeGenerate={() => {
          if (!isLoggedIn) { onLoginClick(); return false; }
          if (!apiConfigured) { onConfigureApi(); return false; }
          return true;
        }}
        requirePrompt width="100%" onGenTypeChange={setGenType} showToast={showGlobalToast} submissionMode
        onGenerate={(payload) => {
          if (!isLoggedIn) { onLoginClick(); return; }
          onSubmit({ id: crypto.randomUUID(), ownerId, sessionKey, payload });
        }} />
    </section>
  );
}
