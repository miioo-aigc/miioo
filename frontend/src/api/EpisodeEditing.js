/** 第14批：以分集修订和稳定请求推进剪辑状态。 */
import { requestJson } from './request';
import { runProjectWrite } from './projectWriteJournal';
import { invalidate } from '../utils/cache';
import { K } from '../utils/cacheKeys';
import { isEpisodeEditingUnlocked } from '../utils/EpisodeEditingProgress';

export async function apiStartEpisodeEditing(projectId, episodeId) {
  if (!projectId || !episodeId) throw new Error('请先选择分集');
  const episode = await runProjectWrite('episode-start-edit:' + episodeId, {projectId,episodeId}, async(record,save) => {
    if(!record.body){
      const list=await requestJson('/api/v1/drama-projects/'+encodeURIComponent(projectId)+'/episodes');
      const current=list.items?.find(item=>item.id===episodeId&&item.projectId===projectId);
      if(!Number.isSafeInteger(current?.revision))throw new Error('分集归属或修订异常');
      record.body={requestId:record.requestId,baseRevision:current.revision};save();
    }
    return requestJson('/api/v1/drama-episodes/'+encodeURIComponent(episodeId)+'/start-edit',{method:'POST',body:record.body});
  });
  if (String(episode?.id) !== String(episodeId) || String(episode?.projectId) !== String(projectId) || !isEpisodeEditingUnlocked(episode)) {
    throw new Error('服务器未确认该分集的剪辑状态，请刷新后重试');
  }
  invalidate(K.episodes(projectId));
  invalidate(K.projectOverview(projectId));
  return {...episode,project_id:episode.projectId,episode_number:episode.episodeNumber};
}
