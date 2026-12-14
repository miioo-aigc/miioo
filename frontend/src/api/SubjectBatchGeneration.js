import { requestJson, getAuthSessionGeneration, assertAuthSessionGeneration } from './request.js';
import { runProjectWrite, readProjectWrite } from './projectWriteJournal.js';
import { apiListModels } from './config.js';
import { readSubjectGenerationTask } from './SubjectGeneration.js';

export async function submitSubjectBatch(projectId, input, onAccepted) {
  const subjectIds = input.subject_ids;
  if (!Array.isArray(subjectIds) || subjectIds.length > 54 || new Set(subjectIds).size !== subjectIds.length) throw new Error('一次最多选择54个不同主体，请调整选择');
  return runProjectWrite('subject-batch:' + projectId, input, async (record, save) => {
    if (!record.body) {
      const models = await apiListModels({ category: 'image', availableOnly: true, fresh: true });
      const matches = models.filter(model => model.modelRef === input.model || model.model_id === input.model || model.id === input.model);
      if (matches.length !== 1 || !matches[0].modelRef) throw new Error('所选模型不可用或身份不明确，请重新选择');
      const project = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId));
      if (project?.id !== projectId || !Number.isSafeInteger(project?.revision)) throw new Error('项目版本读取失败');
      record.body = { requestId: record.requestId, baseRevision: project.revision, modelRef: matches[0].modelRef,
        subjectIds, onlyWithoutPrimary: Boolean(input.only_undrafted),
        ...(input.generation_mode ? { generationMode: input.generation_mode } : {}),
        parameters: { ...(input.resolution ? { size: input.resolution } : {}), ...(input.ratio ? { aspect_ratio: input.ratio } : {}) } };
      save();
    }
    const task = record.taskId
      ? await readSubjectGenerationTask(projectId, record.taskId, { batch: true })
      : await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/subject-generations', { method: 'POST', body: record.body });
    if (!task?.id || task.projectId !== projectId || !['pending','running','succeeded','failed','conflicted','unknown'].includes(task.state)) throw new Error('批量任务结果尚未确认，请保持原输入重试');
    record.taskId = task.id; record.operation = task.id; save();
    await onAccepted?.(task.id);
    return { ...task, task_id: task.id, status: task.state };
  });
}
/** 使用持久任务逐项观察，不要求后端提供旧SSE协议。 */
export async function observeSubjectBatch(projectId, input, { onTaskCreated, onSubjectImage, onSubjectError, onComplete, signal } = {}) {
  const generation = getAuthSessionGeneration();
  const check = () => { signal?.throwIfAborted(); assertAuthSessionGeneration(generation); };
  check();
  const accepted = await submitSubjectBatch(projectId, input, onTaskCreated);
  const seen = new Set(); let failures = 0;
  for (let poll = 0; poll < 200; poll++) {
    check();
    let task;
    try { task = await readSubjectGenerationTask(projectId, accepted.id, { batch: true }); failures = 0; }
    catch (error) {
      check();
      if (error.taskTerminal || error.code === 'TASK_UNKNOWN' || ++failures >= 3) throw error;
      await new Promise(resolve => setTimeout(resolve, 2500)); continue;
    }
    check();
    for (const item of task.results || []) {
      const id = item.subject_id;
      if (!input.subject_ids.includes(id) || seen.has(id)) continue;
      if (item.image_url) { seen.add(id); await onSubjectImage?.(id, item.image_url, item); }
      else if (item.error) { seen.add(id); await onSubjectError?.(id, item.error); }
    }
    if (['failed', 'conflicted', 'unknown'].includes(task.state)) throw Object.assign(new Error(task.errorCode || '批量任务未全部完成，已保留成功结果和原任务'), { code: task.state === 'unknown' ? 'TASK_UNKNOWN' : 'BATCH_FAILED' });
    if (task.status === 'completed') {
      // 只跳过可证明已由后端过滤的定稿项，不能把缺结果冒充成功。
      if (input.only_undrafted) {
        const current = await requestJson('/api/v1/drama-projects/' + encodeURIComponent(projectId) + '/subjects');
        check();
        if (!Array.isArray(current?.items)) throw new Error('批量过滤结果无法确认，请保留原任务');
        for (const id of input.subject_ids) {
          if (!seen.has(id) && current.items.some(subject => subject.id === id && subject.primaryCandidateId)) {
            seen.add(id); await onSubjectError?.(id, '已有主图，跳过生成');
          }
        }
      }
      if (!input.subject_ids.every(id => seen.has(id))) throw new Error('批量任务已结束但逐项结果不完整，原任务已保留');
      check(); await onComplete?.(); return task;
    }
    await new Promise(resolve => setTimeout(resolve, 2500));
  }
  throw new Error('批量任务等待超时，原任务已保留，请稍后恢复');
}

/** 仅恢复本账号项目中冻结的原受理，不重新解析选模或改请求参数。 */
export async function recoverSubjectBatchSubmission(projectId) {
  const record = readProjectWrite('subject-batch:' + projectId);
  if (!record?.body || !record.fingerprint) return null;
  const input = JSON.parse(record.fingerprint);
  const accepted = await submitSubjectBatch(projectId, input);
  return { accepted, input };
}
