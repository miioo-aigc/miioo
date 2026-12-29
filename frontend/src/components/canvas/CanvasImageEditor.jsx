import { useEffect, useState } from 'react';
import LocalImageEditor from '../image-edit/LocalImageEditor';
import { showGlobalToast } from '../../stores/toastStore';
import { loadCanvasEditSource } from './CanvasEditSource.js';

export default function CanvasImageEditor({ editor, refresh, onClose }) {
  const [ready, setReady] = useState(null);
  const { card } = editor;
  useEffect(() => {
    const controller = new AbortController();
    let owned;
    loadCanvasEditSource(card, refresh, controller.signal).then(url => {
      if (url !== card.imageUrl) owned = url;
      if (controller.signal.aborted) {
        if (owned) URL.revokeObjectURL(owned);
        return;
      }
      setReady({ source: card, card: { ...card, imageUrl: url, originalUrl: url } });
    }).catch(() => {
      if (controller.signal.aborted) return;
      showGlobalToast('原图加载失败，请重新打开图片编辑', 'error');
      onClose();
    });
    return () => {
      controller.abort();
      if (owned) URL.revokeObjectURL(owned);
    };
  }, [card, refresh, onClose]);
  if (ready?.source !== card) return null;
  return <LocalImageEditor {...editor} card={ready.card} onClose={onClose} />;
}
