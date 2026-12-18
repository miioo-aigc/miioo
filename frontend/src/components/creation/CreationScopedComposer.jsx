import { useEffect, useMemo, useRef, useState } from 'react';
import CreationInputCard from './CreationInputCard';
import { readCreationDraft, createScopedCreationDraftStorage } from './CreationDraftStorage';
import { apiListModels } from '../../api/config';
import { getAuthSessionGeneration } from '../../api/request';
import { adaptModels, creationComposerInput, getModelParams } from '../../utils/modelAdapter';
import { creationConversationTransport } from '../../api/CreationConversationHttp';
import { inputReferenceEntries, isRemoteReference } from './CreationReferenceAvailability';
import RemoteReadStatus from '../feedback/RemoteReadStatus';

// 仅在恢复远程预览时按轮次批量重签。
async function restorePreviews(draft, resolve) {
  if (!draft) return draft;
  const groups = new Map();
  for (const { file } of inputReferenceEntries(draft)) {
    if (!isRemoteReference(file) || !file.assetId) continue;
    if (!groups.has(file.turnId)) groups.set(file.turnId, []);
    groups.get(file.turnId).push(file);
  }
  if (!groups.size) return draft;
  const restored = new Map();
  await Promise.all([...groups].map(async ([turnId, files]) => {
    const references = files.map(file => file.isLiveMaterial ? { materialId: file.assetId } : { assetId: file.assetId });
    const previews = await resolve({ turnId, references });
    files.forEach((file, i) => restored.set(file, { ...file, ...previews[i], referenceUnavailable: !previews[i].available }));
  }));
  const replace = file => restored.get(file) || file;
  return { ...draft, files: draft.files?.map(replace), firstFrameFile: replace(draft.firstFrameFile), lastFrameFile: replace(draft.lastFrameFile) };
}

/** Key by owner/session at the caller. Keep the current editor visible while the next type loads. */
export default function CreationScopedComposer({ ownerId, sessionKey, genType, onRegisterSaveDraft, previewModels = null, matchPreviewModel, preserveGuestDraft = false, hideLoadingStatus = false, appearClassName = '', onBeforeGenerate, onGenerate, resolveDraftReferences = creationConversationTransport.resolveDraftReferences, ...props }) {
  const previousScope = useRef({ ownerId, sessionKey });
  const reeditModel = props.prefillData?.model;
  const [ready, setLoaded] = useState(null);
  const pending = useMemo(() => ({ genType, ownerId, reeditModel, previewModels, data: [], modelOptions: [], capabilitiesMap: {} }),
    [genType, ownerId, reeditModel, previewModels]);
  const loaded = ready || pending;
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [model, setModel] = useState('');
  useEffect(() => {
    const generation = getAuthSessionGeneration();
    const storage = createScopedCreationDraftStorage({ ownerId, sessionKey }, () => generation === getAuthSessionGeneration(), props.submissionMode);
    let cancelled = false;
    let adopted = false;
    const prior = previousScope.current;
    previousScope.current = { ownerId, sessionKey };
    const readDraft = async () => {
      const draft = await storage.read(genType);
      const adoptGuest = preserveGuestDraft && String(prior.ownerId).startsWith('home-guest:')
        && !String(ownerId).startsWith('home-guest:') && prior.sessionKey === sessionKey;
      const saved = draft || (adoptGuest ? await readCreationDraft(genType, prior) : null);
      if (previewModels || cancelled || generation !== getAuthSessionGeneration() || reeditModel) return saved;
      return restorePreviews(saved, resolveDraftReferences);
    };
    Promise.all([
      readDraft(),
      previewModels ? Promise.resolve(previewModels) : apiListModels({ category: genType === 'dubbing' ? 'voice' : genType, fresh: true, availableOnly: true }),
    ]).then(([draft, records]) => {
      if (cancelled || generation !== getAuthSessionGeneration()) return;
      // 同名路由用稳定身份区分，保留其余目录的聚合子路由选择。
      const ids = new Set();
      const repeated = new Set();
      for (const item of records) {
        if (ids.has(item.model_id)) repeated.add(item.model_id);
        ids.add(item.model_id);
      }
      const data = records.map(item => repeated.has(item.model_id) ? { ...item, model_id: item.modelRef } : item);
      const { modelOptions, capabilitiesMap } = adaptModels(data, genType);
      const defaultId = data.find((item) => item.is_default && item.is_enabled)?.model_id;
      const defaultOption = modelOptions.find((item) => item.value === defaultId || item.sourceModelIds?.includes(defaultId));
      const savedOption = modelOptions.find((item) => item.value === draft?.model || item.sourceModelIds?.includes(draft?.model))
        ?? (!previewModels && matchPreviewModel?.(draft?.model, modelOptions));
      const reeditId = data.find(item => item.modelRef === reeditModel)?.model_id;
      const reeditOption = modelOptions.find(item => item.value === reeditId || item.sourceModelIds?.includes(reeditId));
      const selectedModel = reeditOption?.value || savedOption?.value || defaultOption?.value || modelOptions[0]?.value || '';
      setModel(selectedModel);
      setError('');
      // If a saved model is no longer available, preserve content/files, use the valid model's defaults.
      const initialDraft = savedOption ? draft : draft && Object.fromEntries(Object.entries(draft).filter(([key]) => !['ratio', 'resolution', 'count', 'videoRatio', 'videoResolution', 'videoDuration', 'refMode'].includes(key)));
      if (initialDraft) void storage.save(genType, { ...initialDraft, model: selectedModel });
      adopted = true;
      setLoaded({ genType, reeditModel, data, draft: initialDraft, previewModels, ownerId, modelOptions, capabilitiesMap, storage });
    }).catch(error => { if (!cancelled) setError(error.message || '模型或草稿读取失败，请重试'); });
    return () => { cancelled = true; if (!adopted) storage.dispose(); };
  }, [ownerId, sessionKey, genType, reeditModel, attempt, previewModels, matchPreviewModel, preserveGuestDraft, resolveDraftReferences, props.submissionMode]);
  useEffect(() => () => ready?.storage.dispose(), [ready]);
  const params = useMemo(() => loaded ? getModelParams(loaded.genType, model, loaded.capabilitiesMap) : null, [loaded, model]);
  if (!ready && !props.submissionMode) {
    if (!error && hideLoadingStatus) return null;
    return <RemoteReadStatus loading={!error} error={error} onRetry={() => setAttempt((value) => value + 1)} />;
  }
  const switching = loaded.genType !== genType || loaded.reeditModel !== reeditModel || loaded.previewModels !== previewModels || loaded.ownerId !== ownerId;
  return <>
    {error && <RemoteReadStatus error={error} onRetry={() => setAttempt((value) => value + 1)} />}
    <div className={appearClassName || undefined} inert={switching || undefined} aria-busy={switching || undefined}
      style={{ height: props.dubbingParamsExpanded && loaded.genType === 'dubbing' ? '100%' : 'auto' }}>
    <CreationInputCard key={JSON.stringify([loaded.genType, loaded.reeditModel || null, loaded.previewModels ? 'preview' : 'live', loaded.ownerId])} {...props}
    onBeforeGenerate={onBeforeGenerate}
    onGenerate={payload => onGenerate(creationComposerInput(payload, loaded.data))}
    prefillVersion={switching ? 0 : props.prefillVersion} prefillData={switching ? null : props.prefillData}
    draftPending={!ready} disabled={props.disabled || switching}
    submissionBlockedReason={!ready ? '创作配置加载完成后即可发送' : switching ? '正在切换生成类型' : props.submissionBlockedReason}
    genType={loaded.genType} model={model} onModelChange={setModel}
    modelOptions={loaded.modelOptions} capabilitiesMap={loaded.capabilitiesMap} creationParams={params}
    initialDraft={loaded.draft} draftStorage={loaded.storage} onRegisterSaveDraft={onRegisterSaveDraft} />
    </div>
  </>;
}
