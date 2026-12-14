/** 分镜媒体生成协调：保存最新输入、幂等受理、原任务查询、完整批量目标。 */
import { useRef } from 'react';
import { submitShotMediaGeneration, readShotMediaGeneration } from '../api/ShotMediaGeneration';
import { apiUpdateStoryboardCreationForm } from '../api/storyboard';
import { listStoryboardV1 } from '../api/StoryboardV1Adapter';
import { normalizeStoryboardList } from '../utils/storyboardDataAdapter';
import { addPendingTask, removePendingTask, assertPendingTaskStorageReady } from '../utils/taskPersistence';

export default function useShotMediaGeneration({ projectId, ownerId, episodeId, projectRatio,
  captureGenerationScope, isGenerating, generatingImages, generatingVideos, setGeneratingImages, setGeneratingVideos,
  showToast, shotsRef, imageFormStateRef, videoFormStateRef, creationFormSaveTimersRef,
  creationFormSaveQueuesRef, storyboardSaveQueuesRef, beginMediaTask, addPendingCandidate, bindPendingCandidate,
  removePendingCandidate, applyMediaTaskResults, storyboardSubjects }) {
  const active = useRef(new Set());
  async function runShotMedia(type, shot, params, scopeOverride) {
    const isCurrent = scopeOverride || captureGenerationScope();
    const identity = projectId + ':' + episodeId + ':' + shot.id;
    if (!isCurrent()) throw new Error('已离开原分集');
    if (active.current.has(identity)) throw new Error('当前镜头正在生成，请勿重复提交');
    active.current.add(identity);
    let taskId = null; let settled = false; let submissionId; let pendingClientId; let finish; let preparing = true;
    try {
      assertPendingTaskStorageReady(projectId, ownerId);
      pendingClientId = addPendingCandidate(shot.id, type);
      finish = beginMediaTask(type, shot.id);
      submissionId = 'submission-' + crypto.randomUUID();
      addPendingTask(projectId, { taskId: submissionId, shotId: shot.id, episodeId, ownerId, type, submissionUnknown: true, transport: 'drama-v1' });
      const persistAccepted = raw => {
        taskId = raw.id;
        addPendingTask(projectId, { taskId, shotId: shot.id, episodeId, ownerId, type, transport: 'drama-v1' });
        removePendingTask(projectId, submissionId, ownerId);
      };
      let accepted;
      {
        const timer = creationFormSaveTimersRef.current.get(shot.id);
        if (timer) { clearTimeout(timer); creationFormSaveTimersRef.current.delete(shot.id); }
        await storyboardSaveQueuesRef.current.get(shot.id)?.wait();
        await creationFormSaveQueuesRef.current.get(shot.id)?.wait();
        const current = shotsRef.current.find(item => item.id === shot.id) || shot;
        const image = type === 'image'
          ? { ...(imageFormStateRef.current[shot.id] || current.creationForm?.image || {}), ...params }
          : imageFormStateRef.current[shot.id] || current.creationForm?.image;
        const video = type === 'video'
          ? { ...(videoFormStateRef.current[shot.id] || current.creationForm?.video || {}), ...params, ...(params.uiReferenceMode === 'frame' ? { prompt: videoFormStateRef.current[shot.id]?.prompt ?? current.creationForm?.video?.prompt, frame_prompt: params.prompt } : {}) }
          : videoFormStateRef.current[shot.id] || current.creationForm?.video;
        await apiUpdateStoryboardCreationForm(projectId, shot.id, { image, video, mainRefs: current.mainRefs });
        if (!isCurrent()) throw new Error('已离开原分集，未提交生成');
        preparing = false;
        accepted = await submitShotMediaGeneration(projectId, episodeId, shot.id, type, { ...params, ratio: projectRatio, sound_effect: params.sound, submissionKey: submissionId }, persistAccepted);
      }
      taskId = accepted.task_id || accepted.id;
      addPendingTask(projectId, { taskId, shotId: shot.id, episodeId, ownerId, type, transport: 'drama-v1' });
      removePendingTask(projectId, submissionId, ownerId);
      if (!isCurrent()) throw new Error('已离开原分集，任务已保留');
      bindPendingCandidate(shot.id, pendingClientId, taskId);
      for (let attempt = 0; attempt < 1200; attempt++) {
        if (attempt) await new Promise(resolve => setTimeout(resolve, 3000));
        if (!isCurrent()) throw new Error('已离开原分集，任务已保留');
        const task = await readShotMediaGeneration(projectId, taskId, shot.id, type);
        if (!isCurrent()) throw new Error('已离开原分集，任务已保留');
        if (task.results.length) await applyMediaTaskResults(shot.id, task, type, isCurrent);
        if (task.status === 'unknown') throw new Error('本次生成结果尚未确认，原任务已保留；再次点击将发起新的生成');
        if (['completed','failed'].includes(task.status)) {
          settled = true;
          if (task.status === 'failed') throw new Error(task.error || '生成失败，成功候选已保留');
          if (!task.results.length) throw new Error('任务结束但没有生成候选，请核对任务结果');
          return { ...task.results[0], candidates: task.results };
        }
      }
      throw new Error('查询超时，原任务已保留');
    } catch (error) {
      if (preparing && !taskId && submissionId) removePendingTask(projectId, submissionId, ownerId);
      if (!preparing && !taskId && submissionId && error.status >= 400 && error.status < 500 && ![408,429].includes(error.status)) removePendingTask(projectId, submissionId, ownerId);
      throw error;
    } finally {
      active.current.delete(identity);
      if (isCurrent()) {
        if (taskId && settled) {
          try { removePendingTask(projectId, taskId, ownerId); }
          catch (error) { showToast(error.message, 'error'); }
        }
        if (pendingClientId) removePendingCandidate(taskId || pendingClientId, shot.id);
        finish?.();
      }
    }
  }
  async function runBatch(type, params) {
    const isCurrent = captureGenerationScope();
    if (!isCurrent() || isGenerating || generatingImages || generatingVideos) return;
    const setBusy = type === 'image' ? setGeneratingImages : setGeneratingVideos;
    setBusy(true); let succeeded = 0; let failed = 0;
    try {
      const all = await listStoryboardV1(projectId, { episode_id: episodeId });
      const targets = normalizeStoryboardList(all, storyboardSubjects, 0, projectId)
        .filter(shot => !params.only_undrafted || (!shot.storyboardImage && !shot.storyboardVideo));
      for (const shot of targets) {
        if (!isCurrent()) return;
        try {
          const video = videoFormStateRef.current[shot.id] || shot.creationForm?.video || {};
          const mode = video.referenceMode || video.tab || 'all';
          await runShotMedia(type, shot, { ...params, ...(type === 'video' ? { generate_mode: mode === 'frame'
            ? video.refFirstFrame && video.refLastFrame ? 'start_end' : video.refLastFrame ? 'last_frame' : 'first_frame'
            : undefined } : {}) }, isCurrent);
          succeeded++;
        } catch (error) { failed++; if (isCurrent()) showToast(error.message, 'error'); }
      }
      if (isCurrent()) showToast('批量生成完成，成功 ' + succeeded + '，失败或待确认 ' + failed, failed ? 'warning' : 'success');
    } catch (error) { if (isCurrent()) showToast(error.message, 'error'); }
    finally { if (isCurrent()) setBusy(false); }
  }
  return { runShotMedia, startBatchGenImages: params => runBatch('image', params), startBatchGenVideos: params => runBatch('video', params) };
}
