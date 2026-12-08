import { useEffect, useState } from 'react';
import { subscribeAssetChanges } from '../../utils/assetManagementEvents';
import { checkDraftReferences, inputReferenceEntries, isRemoteReference, referenceUnavailable } from './CreationReferenceAvailability';

/** Check restored drafts and refresh on source changes/focus. Late checks cannot update another draft. */
export function useCreationReferenceAvailability({ enabled, files, firstFrameFile, lastFrameFile, resolve }) {
  const [version, setVersion] = useState(0);
  const [checked, setChecked] = useState(null);
  useEffect(() => {
    if (!enabled) return;
    return subscribeAssetChanges(({ domain }) => {
      if (['history', 'library', 'recycle', 'focus'].includes(domain)) setVersion(value => value + 1);
    });
  }, [enabled]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    checkDraftReferences({ files, firstFrameFile, lastFrameFile }, resolve).then(statuses => {
      if (active) setChecked({ files, firstFrameFile, lastFrameFile, version, statuses });
    }).catch(error => {
      if (active) setChecked({ files, firstFrameFile, lastFrameFile, version, error: error.message });
    });
    return () => { active = false; };
  }, [enabled, files, firstFrameFile, lastFrameFile, resolve, version]);
  const input = { files, firstFrameFile, lastFrameFile };
  const entries = inputReferenceEntries(input);
  const remote = entries.some(({ file }) => isRemoteReference(file));
  const current = checked?.files === files && checked.firstFrameFile === firstFrameFile && checked.lastFrameFile === lastFrameFile && checked.version === version;
  const unavailable = entries.some(({ key, file }) => current ? checked.statuses?.get(key)?.available === false || referenceUnavailable(file) : referenceUnavailable(file));
  const reason = !enabled ? '' : unavailable ? '参考素材已不可用，请移除或替换后再提交'
    : remote && !current ? '正在检查参考素材…' : current ? checked?.error || '' : '';
  return { reason, decorate: (file, key) => {
    const status = current ? checked.statuses?.get(key) : null;
    return status?.available === false ? { ...file, referenceUnavailable: true } : file;
  } };
}
