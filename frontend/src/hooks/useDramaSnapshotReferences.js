import { useEffect, useState } from 'react';
import { getAuthSessionGeneration } from '../api/request';
import { resolveDramaReferences } from '../api/DramaSnapshotReferences';

/** 只在详情打开时取本次快照的短期地址，切图、切项目和切账号后不复用旧地址。 */
export function useDramaSnapshotReferences(projectId, references) {
  const generation = getAuthSessionGeneration();
  const [resolved, setResolved] = useState(null);
  useEffect(() => {
    if (!projectId || !references?.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    resolveDramaReferences(projectId, references, { signal }).then(items => {
      if (!signal.aborted && generation === getAuthSessionGeneration()) {
        setResolved({ generation, projectId, references, items });
      }
    }).catch(error => {
      if (!signal.aborted && error.name !== 'AbortError') console.warn('[项目详情] 参考素材读取失败', error);
    });
    return () => controller.abort();
  }, [generation, projectId, references]);
  return resolved?.generation === generation && resolved.projectId === projectId && resolved.references === references
    ? resolved.items : [];
}
