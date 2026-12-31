/** 主体页首次抽分镜与重新抽分镜的持久任务入口。 */
import { requestJson } from './request.js';
import { modelFailureMessage } from '../utils/ProviderModelMessages.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { apiListModels } from './config.js';
import { readStoryboardVersion } from './DramaStoryboards.js';

export function projectStoryboardTask(task, projectId) {
  if (!task?.id || task.projectId !== projectId || !['pending','running','succeeded','failed','conflicted','unknown'].includes(task.state)) throw new Error('分镜任务身份或状态异常');
  if (task.state === 'unknown') throw Object.assign(new Error('分镜任务结果尚未确认，请保留原任务'), { code: 'TASK_UNKNOWN' });
  const message = task.errorMessage || task.errorCode ? modelFailureMessage(task.errorMessage, '生成失败，请稍后重试', task.errorCode) : null;
  return { ...task, task_id: task.id, status: task.state === 'succeeded' ? 'completed' : task.state === 'conflicted' ? 'failed' : task.state, error: message, error_message: message };
}
export async function readStoryboardGenerationTask(projectId, taskId) {
  return projectStoryboardTask(await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/tasks/' + encodeURIComponent(taskId)), projectId);
}
export async function submitStoryboardGeneration(projectId, { episode_id, model, instruction } = {}) {
  if (!episode_id) throw new Error('没有可抽取分镜的正式分集，请先发布剧本解构');
  return runProjectWrite('storyboard-generation:' + projectId + ':' + episode_id, { episode_id, model: model || null, instruction: instruction || null }, async (record, save) => {
    if (!record.body) {
      const models = await apiListModels({ category: 'chat', availableOnly: true, fresh: true });
      const matches = model ? models.filter(item => item.modelRef === model || item.id === model || item.model_id === model) : models.filter(item => item.is_default);
      if (matches.length !== 1 || !matches[0].modelRef) throw Object.assign(new Error('请先在API配置中设置可用的默认文本模型'), { status: 422 });
      const current = await readStoryboardVersion(projectId, episode_id);
      record.body = { requestId: record.requestId, modelRef: matches[0].modelRef, ...(current.set ? { baseSetRevision: current.set.revision } : {}), ...(instruction ? { instruction } : {}) }; save();
    }
    const raw = record.taskId
      ? await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/tasks/' + encodeURIComponent(record.taskId))
      : await requestJson('/api/v1/drama-episodes/' + encodeURIComponent(episode_id) + '/storyboard/generations', { method: 'POST', body: record.body });
    // 先保存已受理身份，再解释unknown等状态，避免编号因抛错丢失。
    if (raw?.id && raw.projectId === projectId) { record.taskId = raw.id; save(); }
    return projectStoryboardTask(raw, projectId);
  });
}
export async function submitFirstStoryboardGeneration(projectId, options = {}) {
  const episodes = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/episodes');
  if (!Array.isArray(episodes?.items)) throw new Error('正式分集列表响应异常');
  const first = [...episodes.items].sort((a,b) => a.episodeNumber - b.episodeNumber)[0];
  return submitStoryboardGeneration(projectId, { episode_id: first?.id, model: options.model, instruction: options.instruction });
}

/** 仅恢复有冻结请求体的原请求；旧占位缺少身份时不创建替代任务。 */
export async function recoverStoryboardGeneration(projectId) {
  const episodes = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/episodes');
  if (!Array.isArray(episodes?.items)) throw new Error('正式分集列表响应异常');
  const pending = episodes.items.map(episode => ({ episode, record: readProjectWrite('storyboard-generation:' + projectId + ':' + episode.id) }))
    .filter(item => item.record?.body && item.record?.fingerprint);
  if (pending.length > 1) throw new Error('存在多个未确认的分集抽取请求，请先核对原任务');
  if (!pending.length) return null;
  const { episode, record } = pending[0];
  if (record.taskId) return readStoryboardGenerationTask(projectId, record.taskId);
  const input = JSON.parse(record.fingerprint);
  if (input.episode_id !== episode.id) throw new Error('原抽取请求的分集身份不一致');
  return submitStoryboardGeneration(projectId, input);
}
