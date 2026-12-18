import { useEffect, useState } from 'react';
import { apiGetCreationModelNames } from '../api/config';
import { subscribeModelConfig } from '../api/ModelConfigEvents';
import { getAuthSessionGeneration } from '../api/request';

/** 共享请求由 requestJson 在换账号时取消。卸载单个卡片只解除它自己的订阅。 */
export function useCreationModelName(modelRef, mediaType) {
  const generation = getAuthSessionGeneration();
  const [result, setResult] = useState(null);
  useEffect(() => {
    if (!modelRef) return;
    let latest;
    const load = () => {
      const pending = apiGetCreationModelNames(mediaType);
      latest = pending;
      pending.then(names => {
        if (latest === pending && generation === getAuthSessionGeneration()) {
          setResult({ generation, modelRef, mediaType, name: names.get(modelRef) });
        }
      }, error => {
        if (latest !== pending || generation !== getAuthSessionGeneration()) return;
        setResult(null);
        if (error.name !== 'AbortError') console.warn('模型名称读取失败', error.code || error.name);
      });
    };
    load();
    const unsubscribe = subscribeModelConfig(auth => { if (auth === generation) load(); });
    return () => { latest = null; unsubscribe(); };
  }, [generation, modelRef, mediaType]);
  return result?.generation === generation && result.modelRef === modelRef && result.mediaType === mediaType
    ? result.name || '' : '';
}
