import { useEffect, useRef, useState } from 'react';
import { createConversationEntry } from './CreationConversationEntry';
import { expireCreationDraftScope } from './CreationDraftStorage';

/** Same navigation/draft boundary for preview and formal shells; separate storage namespaces. */
export function useCreationConversationNavigation(ownerId, namespace = '', importedDraft = null) {
  const [manager] = useState(() => createConversationEntry(namespace + String(ownerId), window.localStorage));
  const [entry, setEntry] = useState(() => importedDraft ? manager.remember(importedDraft) : manager.enter());
  const saveRef = useRef(null);
  const scopeKey = (key) => namespace + key;
  useEffect(() => {
    if (entry.expiredTemporaryKey && !entry.expiredTemporaryKey.startsWith('draft:')) void expireCreationDraftScope({ ownerId, sessionKey: namespace + entry.expiredTemporaryKey });
  }, [entry.expiredTemporaryKey, ownerId, namespace]);
  const remember = (patch) => setEntry((old) => manager.remember({ ...old, ...patch }));
  return { entry, remember, saveRef, scopeKey, fresh: () => setEntry(manager.fresh()) };
}
