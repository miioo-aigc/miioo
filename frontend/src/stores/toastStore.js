import { create } from 'zustand';
import { certificationMessage, needsVideoCertification } from '../utils/videoCertification.js';

const TOAST_DURATIONS = Object.freeze({
  error: 5000,
  warning: 3000,
  success: 2000,
  info: 2000,
});
let nextToastId = 0;
let nextDownloadToastId = 0;

function normalizeToastArgs(first, second) {
  const knownTypes = new Set(Object.keys(TOAST_DURATIONS));
  const isTypeFirst = knownTypes.has(first);
  const type = isTypeFirst ? first : (second || 'info');
  const message = isTypeFirst ? second : first;
  const duration = TOAST_DURATIONS[type] ?? TOAST_DURATIONS.info;
  return { type, message: String(message ?? ''), duration };
}

export const useToastStore = create((set, get) => ({
  toast: null,
  timer: null,
  downloadToasts: [],
  editNotices: [],
  showEditNotice: (target) => set(state => ({ editNotices: [...state.editNotices, {
    ...target, id: ++nextToastId, expiresAt: Date.now() + 10000,
  }] })),
  dismissEditNotice: id => set(state => ({ editNotices: state.editNotices.filter(item => item.id !== id) })),
  showToast: (first, second, options = {}) => {
    const { type, message, duration: defaultDuration } = normalizeToastArgs(first, second);
    const certification = type === 'error' && needsVideoCertification(message);
    const action = options?.action;
    const duration = Number.isFinite(options.duration) && options.duration > 0
      ? options.duration : action ? 8000 : defaultDuration;
    if (!message) return;
    if (get().timer) clearTimeout(get().timer);
    const id = ++nextToastId;
    if (certification) {
      set({ toast: { id, type, message: certificationMessage, certification }, timer: null });
      return;
    }
    const timer = setTimeout(() => {
      if (get().toast?.id === id) set({ toast: null, timer: null });
    }, duration);
    set({ toast: { id, type, message, action, mutedText: options.mutedText }, timer });
  },
  hideToast: () => {
    if (get().timer) clearTimeout(get().timer);
    set({ toast: null, timer: null });
  },
  showDownloadToast: (message = '正在下载', { id } = {}) => {
    const key = id || `download-${++nextDownloadToastId}`;
    const toast = { id: key, message: String(message || '正在下载'), progress: null };
    set((state) => ({
      downloadToasts: [...state.downloadToasts.filter((item) => item.id !== key), toast],
    }));
    return key;
  },
  setDownloadProgress: (id, progress) => {
    const normalized = normalizeDownloadProgress(progress);
    set((state) => ({
      downloadToasts: state.downloadToasts.map((item) => (
        item.id === id ? { ...item, progress: normalized } : item
      )),
    }));
  },
  hideDownloadToast: (id) => {
    set((state) => ({
      downloadToasts: state.downloadToasts.filter((item) => item.id !== id),
    }));
  },
}));

export const showGlobalToast = (...args) => useToastStore.getState().showToast(...args);

function normalizeDownloadProgress(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return null;
  const ratio = Number(value) <= 1 ? Number(value) * 100 : Number(value);
  return Math.max(0, Math.min(100, Math.round(ratio)));
}

export const startGlobalDownloadToast = (...args) => useToastStore.getState().showDownloadToast(...args);
export const updateGlobalDownloadProgress = (id, progress) => useToastStore.getState().setDownloadProgress(id, progress);
export const hideGlobalDownloadToast = (id) => useToastStore.getState().hideDownloadToast(id);
