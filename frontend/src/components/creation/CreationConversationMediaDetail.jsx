import { VideoEditSubmissionContext } from '../video-edit/VideoEditSubmissionContext';
import { showGlobalToast } from '../../stores/toastStore';
import { createPortal } from 'react-dom';
import CreationVideoDetailModal from '../CreationVideoDetailModal';
import CreationAudioDetailModal from './CreationAudioDetailModal';

/** Detail follows the current source slot, so delete changes remain in sync. */
export default function CreationConversationMediaDetail({ detail, store, actions, onClose }) {
  if (!detail) return null;
  const { card, destination } = detail;
  const state = store.getState();
  const slot = state.turns[destination.sessionId]?.[destination.turnId]?.cards?.[destination.slotIndex];
  if (state.deletedSessions[destination.sessionId] || !slot || slot.id !== destination.outputId || slot.status === 'deleted') return null;
  const current = { ...card, ...slot };
  const common = { ...current, onClose,
    onSaveToAsset: actions.saveToAsset ? () => actions.saveToAsset(current, destination) : undefined,
    onDownload: () => actions.download(current, destination),
    onDelete: () => actions.delete(current, destination) };
  return createPortal(current.type === 'video'
    ? <VideoEditSubmissionContext.Provider value={{
      subscribe: actions.editVideo.subscribe,
      getSnapshot: mode => actions.editVideo.getSnapshot(destination, mode),
      submit: async (_source, options, onStarted) => {
        try {
          return await actions.editVideo(current, destination, options, onStarted);
        } catch (error) { showGlobalToast(error.message, 'error'); return null; }
      },
    }}><CreationVideoDetailModal {...common} initialEdit={card.initialEdit} sourceAsset={current} conversationDestination={destination}
      originalVideoUrl={current.downloadUrl || current.originalUrl || current.videoUrl} /></VideoEditSubmissionContext.Provider>
    : <CreationAudioDetailModal {...common} onSpeed={actions.editAudio ? options => actions.editAudio(current, destination, options) : undefined} onTrim={actions.editAudio ? (options) => actions.editAudio(current, destination, options) : undefined} />, document.body);
}
