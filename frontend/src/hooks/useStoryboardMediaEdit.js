import { useCallback, useEffect, useRef, useState } from 'react';
import { runStoryboardMediaEdit } from '../api/StoryboardMediaEdit';
import { getAuthSessionGeneration } from '../api/request';
import { showGlobalToast } from '../stores/toastStore';
import { notifyMediaEditAccepted } from '../stores/mediaEditNotice.js';

/** 复用图片/视频编辑弹窗宿主协议，结果由镜头领域追加，不进入旧创作接口。 */
export default function useStoryboardMediaEdit({ projectId, shotId, candidate, onResult }) {
  const [states, setStates] = useState({});
  const listeners = useRef(new Set());
  const snapshots = useRef({});
  const running = useRef(new Map());
  const generationScope = getAuthSessionGeneration();
  const lastOptions = useRef(new Map());
  const resultCallback = useRef(onResult);
  useEffect(() => { resultCallback.current = onResult; }, [onResult]);
  const publish = useCallback((mode, value) => {
    snapshots.current = { ...snapshots.current, [mode]: value };
    setStates(snapshots.current);
    listeners.current.forEach(listener => listener());
  }, []);
  const submit = useCallback(async (candidate, options, onStarted) => {
    options ||= lastOptions.current.get(candidate.id);
    if (!options) throw new Error('缺少原编辑参数，请重新选择操作');
    lastOptions.current.set(candidate.id, options);
    const mode = options.mode;
    if (running.current.has(mode)) return running.current.get(mode);
    const generation = getAuthSessionGeneration();
    const work = (async () => {
      publish(mode, { busy: true, active: true, error: '', result: null, pending: { accepted: false } });
      try {
        const result = await runStoryboardMediaEdit({ projectId, shotId, candidate }, options, {
          onAccepted: accepted => {
            if (generation !== getAuthSessionGeneration()) return;
            notifyMediaEditAccepted(accepted, mode === 'frame_extract' ? 'image' : candidate.mediaType);
            publish(mode, { busy: true, active: true, error: '', pending: { accepted } });
            onStarted?.();
          },
        });
        if (generation !== getAuthSessionGeneration()) return;
        await resultCallback.current?.(result);
        publish(mode, { busy: false, active: true, error: '', result, pending: null });
        showGlobalToast(result.mediaType === 'image' ? '编辑图片已保存到当前分镜' : '编辑视频已保存到当前分镜', 'success');
        return result;
      } catch (error) {
        if (generation !== getAuthSessionGeneration()) return;
        publish(mode, { busy: false, active: true, result: null, error: error.message, pending: { accepted: true } });
        showGlobalToast(error.message || '分镜编辑失败', 'error');
        throw error;
      }
    })().finally(() => running.current.delete(mode));
    running.current.set(mode, work);
    return work;
  }, [projectId, shotId, publish]);
  const candidateId = candidate?.id;
  const assetId = candidate?.assetId || candidate?.asset_id;
  useEffect(() => {
    if (!candidateId || !assetId) return;
    const generation = getAuthSessionGeneration();
    let active = true;
    for (const mode of ['crop','flip','inpaint','erase','outpaint','upscale','trim','subtitle_remove','frame_extract']) {
      // 仅查询已受理任务，不自动重发未知提交。
      runStoryboardMediaEdit({ projectId, shotId, candidate: { id: candidateId, assetId } }, { mode, resume: true }).then(result => {
        if (!result || !active || generation !== getAuthSessionGeneration()) return;
        publish(mode, { busy: false, active: true, error: '', result, pending: null });
        resultCallback.current?.(result);
      }).catch(error => {
        if (active && generation === getAuthSessionGeneration()) publish(mode, { busy: false, active: true, result: null, error: error.message, pending: { accepted: true } });
      });
    }
    return () => { active = false; };
  }, [projectId, shotId, candidateId, assetId, publish]);
  const videoHost = { submit: (...args) => submit(...args).catch(() => undefined), subscribe: listener => { listeners.current.add(listener); return () => listeners.current.delete(listener); }, getSnapshot: mode => generationScope === getAuthSessionGeneration() ? snapshots.current[mode] : undefined };
  const imageSave = { submitEdit: ({ card, options }) => submit(card, options) };
  return { states, imageSave, videoHost };
}
