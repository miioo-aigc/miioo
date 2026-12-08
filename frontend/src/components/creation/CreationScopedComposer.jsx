import { useEffect, useMemo, useRef, useState } from 'react';
import CreationInputCard from './CreationInputCard';
import { readCreationDraft, createScopedCreationDraftStorage } from './CreationDraftStorage';
import { apiListModels } from '../../api/config';
import { getAuthSessionGeneration } from '../../api/request';
import { adaptModels, getModelParams } from '../../utils/modelAdapter';
import RemoteReadStatus from '../feedback/RemoteReadStatus';

/** Key by owner/session at the caller. Keep the current editor visible while the next type loads. */
export default function CreationScopedComposer({ ownerId, sessionKey, genType, onRegisterSaveDraft, previewModels = null, preserveGuestDraft = false, onBeforeGenerate, ...props }) {
  const previousScope = useRef({ ownerId, sessionKey });
  const { showToast } = props;
  const reeditModel = props.prefillData?.model;
  const [loaded, setLoaded] = useState(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [model, setModel] = useState('');
  useEffect(() => {
    const generation = getAuthSessionGeneration();
    const storage = createScopedCreationDraftStorage({ ownerId, sessionKey }, () => generation === getAuthSessionGeneration());
    let cancelled = false;
    let adopted = false;
    const prior = previousScope.current;
    previousScope.current = { ownerId, sessionKey };
    Promise.all([
      storage.read(genType).then(async (draft) => draft || (preserveGuestDraft && String(prior.ownerId).startsWith('home-guest:') && !String(ownerId).startsWith('home-guest:') && prior.sessionKey === sessionKey ? await readCreationDraft(genType, prior) : null)),
      previewModels ? Promise.resolve(previewModels) : apiListModels({ category: genType === 'dubbing' ? 'voice' : genType, fresh: true, availableOnly: true }),
    ]).then(([draft, data]) => {
      if (cancelled || generation !== getAuthSessionGeneration()) return;
      const { modelOptions, capabilitiesMap } = adaptModels(data, genType);
      const defaultId = data.find((item) => item.is_default && item.is_enabled)?.model_id;
      const defaultOption = modelOptions.find((item) => item.value === defaultId || item.sourceModelIds?.includes(defaultId));
      const savedOption = modelOptions.find((item) => item.value === draft?.model || item.sourceModelIds?.includes(draft?.model));
      const reeditOption = modelOptions.find((item) => item.value === reeditModel || item.label === reeditModel || item.sourceModelIds?.includes(reeditModel));
      const selectedModel = reeditOption?.value || savedOption?.value || defaultOption?.value || modelOptions[0]?.value || '';
      setModel(selectedModel);
      setError('');
      // If a saved model is no longer available, preserve content/files, use the valid model's defaults.
      if (draft?.model?.startsWith('home-preview-') && !previewModels) showToast?.('warning', '已加载真实模型，请确认模型和参数后再次发送');
      const initialDraft = savedOption ? draft : draft && Object.fromEntries(Object.entries(draft).filter(([key]) => !['ratio', 'resolution', 'count', 'videoRatio', 'videoResolution', 'videoDuration', 'refMode'].includes(key)));
      if (initialDraft) void storage.save(genType, { ...initialDraft, model: selectedModel });
      adopted = true;
      setLoaded({ genType, reeditModel, draft: initialDraft, previewModels, ownerId, modelOptions, capabilitiesMap, storage });
    }).catch(() => { if (!cancelled) setError('模型或草稿读取失败，请重试'); });
    return () => { cancelled = true; if (!adopted) storage.dispose(); };
  }, [ownerId, sessionKey, genType, reeditModel, attempt, previewModels, preserveGuestDraft, showToast]);
  useEffect(() => () => loaded?.storage.dispose(), [loaded]);
  const params = useMemo(() => loaded ? getModelParams(loaded.genType, model, loaded.capabilitiesMap) : null, [loaded, model]);
  if (!loaded) return <RemoteReadStatus loading={!error} error={error} onRetry={() => setAttempt((value) => value + 1)} />;
  const switching = loaded.genType !== genType || loaded.reeditModel !== reeditModel || loaded.previewModels !== previewModels || loaded.ownerId !== ownerId;
  return <>
    {error && <RemoteReadStatus error={error} onRetry={() => setAttempt((value) => value + 1)} />}
    <div inert={switching || undefined} aria-busy={switching || undefined}
      style={{ height: props.dubbingParamsExpanded && loaded.genType === 'dubbing' ? '100%' : 'auto' }}>
    <CreationInputCard key={JSON.stringify([loaded.genType, loaded.reeditModel || null, loaded.previewModels ? 'preview' : 'live', loaded.ownerId])} {...props}
    onBeforeGenerate={onBeforeGenerate}
    prefillVersion={switching ? 0 : props.prefillVersion} prefillData={switching ? null : props.prefillData}
    disabled={props.disabled || switching} submissionBlockedReason={switching ? '正在切换生成类型' : props.submissionBlockedReason}
    genType={loaded.genType} model={model} onModelChange={setModel}
    modelOptions={loaded.modelOptions} capabilitiesMap={loaded.capabilitiesMap} creationParams={params}
    initialDraft={loaded.draft} draftStorage={loaded.storage} onRegisterSaveDraft={onRegisterSaveDraft} />
    </div>
  </>;
}
