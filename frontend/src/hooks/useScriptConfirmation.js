import { useLayoutEffect, useRef, useState } from 'react';
import { requestJson } from '../api/request';
import { apiGetSubjects } from '../api/subject';
import { confirmationFromProject, legacyConfirmation } from '../utils/scriptConfirmation';

export default function useScriptConfirmation(projectId, owner, step, readUnlocked, notify) {
  const [snapshot, setSnapshot] = useState(null);
  const [retry, setRetry] = useState(0);
  const current = useRef(null);
  const key = `miioo_script_intent_${owner}_${projectId}`;
  const path = `/api/v1/drama-projects/${encodeURIComponent(projectId)}`;
  const oldKey = `miioo_script_subject_confirmed_${projectId}`;
  const state = snapshot?.key === key ? snapshot : null;

  useLayoutEffect(() => {
    if (!projectId || !owner) return;
    const scope = { key, writing: false };
    current.current = scope;
    const controller = new AbortController();
    const refresh = () => { if (!scope.writing) setRetry(n => n + 1); };
    const storage = e => { if (e.key === key) refresh(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('storage', storage);
    async function load() {
      const previous = currentValue.current;
      const known = previous?.key === key ? previous : null;
      setSnapshot({ ...known, key, busy: true, error: false });
      try {
        const project = await requestJson(path, { cache: 'no-store', signal: controller.signal });
        if (!project?.id || String(project.id) !== String(projectId)) throw new Error('项目不匹配');
        let value = confirmationFromProject(project, known);
        if (!value) {
          const intent = localStorage.getItem(key);
          if (intent === 'server') throw new Error('服务端缺少确认状态');
          const confirmed = await legacyConfirmation(intent, localStorage.getItem(oldKey), readUnlocked(projectId), async () => {
            const lists = await Promise.all(['character', 'scene', 'prop'].map(type =>
              apiGetSubjects(projectId, { type, limit: 1, deferCovers: true })));
            if (!lists.every(Array.isArray)) throw new Error('主体状态不完整');
            return lists.some(list => list.length > 0);
          });
          value = { confirmed, revision: null };
        }
        if (current.current !== scope) return;
        if (value.revision != null) {
          try { if (localStorage.getItem(key) !== 'server') localStorage.setItem(key, 'server'); } catch { /* 服务端为准 */ }
        } else if (value.confirmed && !localStorage.getItem(key)) localStorage.setItem(key, 'confirm');
        currentValue.current = { key, ...value };
        setSnapshot(currentValue.current);
      } catch (error) {
        if (current.current !== scope) return;
        console.warn('剧本确认状态读取失败', projectId, error);
        setSnapshot({ ...known, key, error: true });
      }
    }
    load();
    return () => {
      current.current = null;
      controller.abort();
      window.removeEventListener('focus', refresh);
      window.removeEventListener('storage', storage);
    };
  }, [key, oldKey, owner, path, projectId, readUnlocked, retry, step]);

  const currentValue = useRef(null);
  async function change(confirmed, reopenLegacy) {
    if (state?.error) { setRetry(n => n + 1); return false; }
    const scope = current.current;
    if (!scope || scope.key !== key || scope.writing || !state || state.busy || state.confirmed === confirmed) return false;
    scope.writing = true;
    setSnapshot({ ...state, busy: true });
    try {
      let next = { confirmed, revision: null };
      if (state.revision != null) {
        const response = await requestJson(`${path}/script-confirmation`, {
          method: 'PUT', body: { script_confirmed: confirmed, expected_revision: state.revision },
        });
        next = confirmationFromProject(response, state);
        if (next.confirmed !== confirmed) throw new Error('未完成剧本确认状态更新');
      } else {
        if (!confirmed) await reopenLegacy();
        localStorage.setItem(key, confirmed ? 'confirm' : 'modify');
        localStorage.setItem(oldKey, String(confirmed));
      }
      console.info('剧本确认状态更新', projectId, next);
      if (current.current !== scope) {
        if (current.current?.key === key) setRetry(n => n + 1);
        return false;
      }
      currentValue.current = { key, ...next };
      setSnapshot(currentValue.current);
      return true;
    } catch (error) {
      if (current.current === scope) {
        console.warn('剧本确认状态保存失败', projectId, error);
        notify('剧本状态未能确认，正在重新读取，请核对后重试');
        setRetry(n => n + 1);
      }
      return false;
    } finally { scope.writing = false; }
  }
  return { confirmed: state?.confirmed ?? null, busy: !state || state.busy, error: state?.error, change };
}
