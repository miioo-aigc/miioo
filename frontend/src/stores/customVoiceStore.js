/** 会话内录音提交状态；弹窗关闭不终止提交，不持久化录音。 */
import { create } from 'zustand';
import { apiCloneRecordedVoice } from '../api/voices';
import { recordingToWave } from '../utils/RecordingWave';
import { showGlobalToast } from './toastStore';
import { getAuthSessionGeneration } from '../api/request';
const controllers = new Set();

export const useCustomVoiceStore = create((set) => ({
  jobs: [],
  submit: (input) => {
    const generation = getAuthSessionGeneration();
    const controller = new AbortController();
    controllers.add(controller);
    const current = () => generation === getAuthSessionGeneration() && !controller.signal.aborted;
    const id = crypto.randomUUID();
    const update = (patch) => { if (current()) set((state) => ({ jobs: state.jobs.map((job) => job.id === id ? { ...job, ...patch } : job) })); };
    set((state) => ({ jobs: [{ id, name: input.name, tags: input.tags, notes: input.notes, submitting: true }, ...state.jobs] }));
    void (async () => {
      let uploaded = false;
      try {
        const file = await recordingToWave(input.audio);
        if (!current()) return;
        uploaded = true;
        const voice = await apiCloneRecordedVoice({ ...input, file, requestId: id, signal: controller.signal });
        if (!voice?.voice_id) throw new Error('接口未返回音色 ID，请刷新列表确认生成结果');
        update({ submitting: false, voice });
      } catch (error) {
        if (!current()) return;
        update({ submitting: false, uncertain: uploaded, error: error.message || '音色生成失败' });
        showGlobalToast('error', uploaded ? '提交结果待确认，请刷新音色列表核实，勿重复生成' : error.message || '音色生成失败');
      } finally {
        controllers.delete(controller);
      }
    })();
  },
  remove: (id) => set((state) => ({ jobs: state.jobs.filter((job) => job.id !== id && job.voice?.voice_id !== id) })),
}));

if (typeof window !== 'undefined') window.addEventListener('auth:session-changed', () => {
  controllers.forEach((controller) => controller.abort());
  controllers.clear();
  useCustomVoiceStore.setState({ jobs: [] });
});
