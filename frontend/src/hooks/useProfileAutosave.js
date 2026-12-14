import { useCallback, useEffect, useRef, useState } from 'react';
import { apiPrepareAvatar, apiUpdateProfile } from '../api/user';
import { getAuthSessionGeneration } from '../api/request';
import { showGlobalToast } from '../stores/toastStore';

// 资料草稿独立于服务器回执；同会话的写入串行，只提交发生变化的字段。
export function useProfileAutosave(user, onUpdated) {
  const [name, setName] = useState(user.name);
  const [avatar, setAvatar] = useState(user.avatarUrl);
  const confirmed = useRef({ name: user.name, avatarUrl: user.avatarUrl });
  const callback = useRef(onUpdated);
  const lifecycle = useRef(0);
  const ownerGeneration = useRef(getAuthSessionGeneration());
  const mounted = useRef(true);
  const revisions = useRef({ name: 0, avatarAssetId: 0 });
  const queue = useRef(Promise.resolve());
  const preview = useRef(null);
  const inflight = useRef(null);
  const uploadController = useRef(null);
  useEffect(() => { callback.current = onUpdated; }, [onUpdated]);
  const clearPreview = useCallback(() => {
    if (preview.current) URL.revokeObjectURL(preview.current);
    preview.current = null;
  }, []);
  useEffect(() => {
    const session = lifecycle;
    mounted.current = true;
    return () => {
      mounted.current = false;
      session.current++;
      uploadController.current?.abort();
      clearPreview();
      if (inflight.current === getAuthSessionGeneration()) showGlobalToast('warning', '资料请求已发送，关闭不能撤回，请重新打开核对保存结果。');
    };
  }, [clearPreview]);
  const capture = useCallback(() => {
    const version = lifecycle.current;
    return () => mounted.current && version === lifecycle.current && ownerGeneration.current === getAuthSessionGeneration();
  }, []);
  const reportError = useCallback((field, error) => {
    const detail = error?.isNetworkError ? '网络异常，保存结果未确认，请核对后再试。' : (error?.message || '保存失败，请核对后再试。');
    showGlobalToast('error', field === 'name' ? detail + '昵称输入已保留，可再次移开输入框重试。' : detail + '已恢复上次确认的头像，可重新选择图片。');
  }, []);
  const save = useCallback((field, value, revision, current) => {
    const execute = async () => {
      if (!current() || revisions.current[field] !== revision) return false;
      if (field === 'name' && confirmed.current.name === value) return true;
      inflight.current = getAuthSessionGeneration();
      try {
        const result = await apiUpdateProfile({ [field]: value });
        if (!current()) return false;
        confirmed.current = { name: result.name, avatarUrl: result.avatarUrl };
        // 同字段新编辑已经发生时，不把旧回执发布为最新资料。
        if (revisions.current[field] !== revision) return false;
        if (field === 'name') {
          callback.current?.({ name: result.name });
          setName(result.name);
        } else {
          callback.current?.({ avatarAssetId: result.avatarAssetId, avatarUrl: result.avatarUrl });
          clearPreview();
          setAvatar(result.avatarUrl);
        }
        return true;
      } catch (error) {
        if (current() && revisions.current[field] === revision) {
          if (field === 'avatarAssetId') { clearPreview(); setAvatar(confirmed.current.avatarUrl); }
          reportError(field, error);
        }
        return false;
      } finally { inflight.current = null; }
    };
    const pending = queue.current.then(execute, execute);
    queue.current = pending.catch(() => {});
    return pending;
  }, [clearPreview, reportError]);
  const editName = useCallback(value => {
    revisions.current.name++;
    setName(value);
  }, []);
  const saveName = useCallback(value => {
    const name = value.trim();
    if (!name) {
      showGlobalToast('error', '请输入用户名');
      return;
    }
    return save('name', name, revisions.current.name, capture());
  }, [save, capture]);
  const uploadAvatar = useCallback(async file => {
    const revision = ++revisions.current.avatarAssetId;
    const current = capture();
    if (!current()) return;
    const latest = () => current() && revisions.current.avatarAssetId === revision;
    uploadController.current?.abort();
    const controller = new AbortController();
    uploadController.current = controller;
    clearPreview();
    preview.current = URL.createObjectURL(file);
    setAvatar(preview.current);
    try {
      const avatarAssetId = await apiPrepareAvatar(file, { signal: controller.signal });
      if (latest()) await save('avatarAssetId', avatarAssetId, revision, current);
    } catch (error) {
      if (latest() && error.name !== 'AbortError') {
        clearPreview();
        setAvatar(confirmed.current.avatarUrl);
        reportError('avatarAssetId', error);
      }
    } finally {
      if (uploadController.current === controller) uploadController.current = null;
    }
  }, [capture, clearPreview, save, reportError]);
  return { name, avatar, editName, saveName, uploadAvatar };
}

