import { readShotMediaGeneration, recoverShotMediaSubmission } from '../api/ShotMediaGeneration';
import { addPendingTask } from '../utils/taskPersistence';
import { useEffect, useRef } from 'react';
import { apiGetTask } from '../api/storyboard';
import { getEpisodeId } from '../components/storyboard/storyboardControlUtils';
import {
  getStoryboardTaskStatus,
  getStoryboardTaskErrorMessage,
  isStoryboardTaskInProgress,
} from '../utils/storyboardTaskAdapter';
import { getPendingTasks, removePendingTask } from '../utils/taskPersistence';

function isFailedTask(task) {
  return ['failed', 'error', 'cancelled', 'canceled'].includes(
    String(getStoryboardTaskStatus(task) || '').toLowerCase(),
  );
}

export default function useStoryboardTaskRecovery({
  projectId,
  ownerId,
  captureGenerationScope,
  episode,
  pollTask,
  showToast,
  setIsGenerating,
  setEpisodeGenerationError,
  beginMediaTask,
  addPendingCandidate,
  removePendingCandidate,
  setGenVideoHistoryMap,
  setGenImageHistoryMap,
  onStoryboardRecovered,
  onMediaRecovered,
}) {
  const episodeId = typeof episode === 'string' ? null : getEpisodeId(episode);
  const callbacksRef = useRef({});
  useEffect(() => {
    callbacksRef.current = {
      pollTask,
      showToast,
      setIsGenerating,
      setEpisodeGenerationError,
      beginMediaTask,
      addPendingCandidate,
      removePendingCandidate,
      setGenVideoHistoryMap,
      setGenImageHistoryMap,
      onStoryboardRecovered,
      onMediaRecovered,
    };
  }, [
    pollTask,
    showToast,
    setIsGenerating,
    setEpisodeGenerationError,
    beginMediaTask,
    addPendingCandidate,
    removePendingCandidate,
    setGenVideoHistoryMap,
    setGenImageHistoryMap,
    onStoryboardRecovered,
    onMediaRecovered,
  ]);

  useEffect(() => {
    if (!projectId || !episodeId) return;

    let pending;
    try {
      pending = getPendingTasks(projectId, episodeId).filter((task) => (
        ownerId && String(task.ownerId) === String(ownerId)
      ));
    } catch (error) {
      callbacksRef.current.showToast(error.message, 'error');
      return;
    }
    if (pending.length === 0) return;
    let active = true;
    const callbacks = callbacksRef.current;
    const isScopeCurrent = captureGenerationScope();
    const isCurrent = () => active && isScopeCurrent();
    const finishMediaTask = (task, setHistory, finish) => {
      try { removePendingTask(projectId, task.taskId, ownerId); }
      catch (error) {
        callbacks.showToast(error.message, 'error');
        return;
      }
      callbacks.removePendingCandidate(task.taskId, task.shotId);
      setHistory((prev) => isCurrent() ? ({
        ...prev,
        [task.shotId]: (prev[task.shotId] ?? []).filter((item) => item.id !== `pending-resume-${task.taskId}`),
      }) : prev);
      finish();
    };

    const resumeStoryboard = async (task) => {
      let settled = false;
      callbacksRef.current.setIsGenerating(true);
      callbacksRef.current.setEpisodeGenerationError(false);
      try {
        if (task.submissionUnknown) throw new Error('提交结果尚未确认，请先核对后台任务，勿重复生成');
        const current = await apiGetTask(task.taskId, projectId);
        if (!isCurrent()) return;
        const finalTask = isStoryboardTaskInProgress(current)
          ? await callbacks.pollTask(task.taskId, undefined, 1000, isCurrent, projectId)
          : current;
        if (!isCurrent()) return;
        const partialFailure = ['partial', 'completed_with_errors', 'completed_with_failures'].includes(getStoryboardTaskStatus(finalTask))
          && Number(finalTask?.fail_count || finalTask?.failCount || 0) > 0;
        if (isFailedTask(finalTask) || partialFailure) {
          settled = true;
          throw new Error(getStoryboardTaskErrorMessage(finalTask) || '分镜生成失败');
        }
        if (!['completed', 'success', 'succeeded', 'done', 'partial'].includes(getStoryboardTaskStatus(finalTask))) {
          throw new Error('任务状态尚未确认，请重新进入当前分集恢复查询');
        }
        await callbacks.onStoryboardRecovered(episodeId, isCurrent);
        settled = isCurrent();
      } catch (error) {
        if (!isCurrent()) return;
        console.error('[StoryboardPage] 恢复重新分镜任务失败:', task.taskId, error);
        callbacksRef.current.setEpisodeGenerationError(true);
        callbacks.showToast(task.submissionUnknown ? error.message : settled ? error.message : '任务读取暂时失败，已保留任务，请重新进入当前分集恢复查询', 'error');
      } finally {
        if (isCurrent() && settled) {
          try {
            removePendingTask(projectId, task.taskId, ownerId);
            callbacks.setIsGenerating(false);
          } catch (error) {
            callbacks.setEpisodeGenerationError(true);
            callbacks.showToast(error.message, 'error');
          }
        }
      }
    };

    const resumeMedia = async (original) => {
      let task = original; let settled = false;
      const finish = callbacks.beginMediaTask(task.type, task.shotId, task.taskId);
      try {
        if (task.submissionUnknown) {
          const accepted = await recoverShotMediaSubmission(projectId, episodeId, task.shotId, task.type, raw => {
            addPendingTask(projectId, { ...task, taskId: raw.id, submissionUnknown: false });
            removePendingTask(projectId, task.taskId, ownerId);
          }, task.taskId.startsWith("submission-") ? task.taskId : undefined);
          if (!accepted) throw new Error('原提交缺少可恢复身份，请保留记录并核对原请求');
          if (!isCurrent()) return;
          const taskId = accepted.task_id || accepted.id;
          addPendingTask(projectId, { ...task, taskId, submissionUnknown: false });
          removePendingTask(projectId, task.taskId, ownerId);
          task = { ...task, taskId, submissionUnknown: false };
        }
        callbacks.addPendingCandidate(task.shotId, task.type, task.taskId);
        for (let attempt = 0; attempt < 1200; attempt++) {
          if (attempt) await new Promise(resolve => setTimeout(resolve, 3000));
          if (!isCurrent()) return;
          const current = await readShotMediaGeneration(projectId, task.taskId, task.shotId, task.type);
          if (!isCurrent()) return;
          if (current.results.length) await callbacks.onMediaRecovered(task.shotId, current, task.type, isCurrent);
          if (current.status === 'completed' && !current.results.length) throw new Error('任务结束但尚未读到候选，已保留原任务');
          if (['completed','failed'].includes(current.status)) {
            settled = true;
            if (current.status === 'failed') throw new Error(current.error || '生成失败，成功结果保留');
            break;
          }
          // 页面自动恢复不重复提示历史unknown；finally释放占位，原记录仍保留。
          if (current.status === 'unknown') return;
        }
      } catch (error) { if (isCurrent()) callbacks.showToast(error.message, 'error'); }
      finally {
        if (isCurrent()) {
          if (settled) finishMediaTask(task, task.type === 'image' ? callbacks.setGenImageHistoryMap : callbacks.setGenVideoHistoryMap, finish);
          else { callbacks.removePendingCandidate(task.taskId, task.shotId); finish(); }
        }
      }
    };

    pending.forEach((task) => {
      if (!isCurrent()) return;
      if (task.type === 'storyboard') resumeStoryboard(task);
      else if (['video','image'].includes(task.type)) resumeMedia(task);
    });
    return () => { active = false; };
  }, [projectId, ownerId, episodeId, captureGenerationScope]);
}
