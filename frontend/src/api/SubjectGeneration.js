import { requestJson } from './request.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { apiListModels } from './config.js';
import { readSubjectRecord, updateSubjectRecord, readSubjectCandidates } from './DramaSubjects.js';

/** 单次生成只提交已确认参数，未知提交保持原请求身份。 */
export async function generateSubject(projectId, subjectId, input) {
  return runProjectWrite('subject-generation:' + subjectId, input, async (record, save) => {
    if (!record.body) {
      const models = await apiListModels({ category: 'image', availableOnly: true, fresh: true });
      const matches = models.filter(model => model.modelRef === input.model || model.id === input.model || model.model_id === input.model);
      if (matches.length !== 1 || !matches[0].modelRef) throw new Error('所选图片模型不可用或身份不明确，请重新选择');
      let subject = await readSubjectRecord(projectId, subjectId);
      if (input.prompt != null && subject.displayPrompt !== input.prompt) {
        subject = await updateSubjectRecord(projectId, subjectId, { displayPrompt: input.prompt, baseRevision: subject.revision });
      }
      const parameters = {};
      if (input.size || input.resolution) parameters.size = input.size || input.resolution;
      if (input.ratio) parameters.aspect_ratio = input.ratio;
      record.body = { requestId: record.requestId, baseRevision: subject.revision, modelRef: matches[0].modelRef,
        ...(input.generation_mode ? { generationMode: input.generation_mode } : {}), parameters };
      save();
    }
    const task = await requestJson('/api/v1/drama-subjects/' + encodeURIComponent(subjectId) + '/generations', { method: 'POST', body: record.body });
    if (!task?.id || task.projectId !== projectId || !task.state) throw new Error('生成受理结果尚未确认，请使用原输入重试');
    return { ...task, _taskId: task.id, task_id: task.id, status: task.state };
  });
}
export async function readSubjectGenerationTask(projectId, taskId, { batch = false } = {}) {
  const task = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/tasks/' + encodeURIComponent(taskId));
  if (task?.id !== taskId || task.projectId !== projectId) throw new Error('主体任务归属或身份异常');
  if (!['pending', 'running', 'succeeded', 'failed', 'conflicted', 'unknown'].includes(task.state)) throw new Error('主体任务状态异常');
  const results = [];
  for (const result of Array.isArray(task.output) ? task.output : []) {
    if (Array.isArray(result.candidateIds) && result.candidateIds.length) {
      const candidates = await readSubjectCandidates(projectId, result.subjectId);
      for (const id of result.candidateIds) {
        const candidate = candidates.items.find(item => item.id === id);
        if (candidate?.taskId === taskId) results.push({ ...candidate, subject_id: result.subjectId });
      }
    } else if (result.errorCode) results.push({ subject_id: result.subjectId, error: result.errorCode });
  }
  if (!batch && task.state === 'unknown') throw Object.assign(new Error('生成结果尚未确认，已保留原任务，请稍后查询'), { code: 'TASK_UNKNOWN' });
  if (!batch && ['failed', 'conflicted'].includes(task.state)) throw Object.assign(new Error(task.errorCode || '主体生成未成功'), { code: task.errorCode || 'TASK_FAILED', taskTerminal: true });
  return { ...task, status: task.state === 'succeeded' ? 'completed' : task.state,
    results, error: task.errorCode || null };
}

/** 未收到任务编号时，仅按保存的原输入重放幂等受理，再查询原任务。 */
export async function recoverSubjectSubmission(projectId, subjectId) {
  const record = readProjectWrite('subject-generation:' + subjectId);
  if (!record?.body || !record.fingerprint) return null;
  const accepted = await generateSubject(projectId, subjectId, JSON.parse(record.fingerprint));
  return readSubjectGenerationTask(projectId, accepted.task_id);
}
