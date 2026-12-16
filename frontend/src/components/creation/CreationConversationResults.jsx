import CreationImageResultCard from './CreationImageResultCard';
import CreationVideoResultCard from './CreationVideoResultCard';
import CreationAudioResultCard from './CreationAudioResultCard';
import { buildCreationResultCards } from './CreationResultData';
import { useLayoutEffect, useRef, useState } from 'react';
import { layoutConversationResults } from './CreationConversationResultLayout';

/** Reuse existing media UI. Actions receive an immutable destination, never current selection.
 * Conversation image editing is routed through the host, with no legacy save fallback. */
export default function CreationConversationResults({ turn, actions = {} }) {
  const containerRef = useRef(null);
  const [availableWidth, setAvailableWidth] = useState(320);
  useLayoutEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailableWidth(entry.contentRect.width));
    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);
  const [mediaRatios, setMediaRatios] = useState({});
  const cards = buildCreationResultCards([{ ...turn, ...(turn.generation || {}), id: turn.id, cards: turn.cards || [] }]);
  const ratio = cards.map((card) => mediaRatios[card.imageUrl || card.videoUrl]).find(Boolean) || turn.generation?.ratio || turn.ratio || '1:1';
  const captureDimensions = (event) => {
    const media = event.target;
    const width = media.naturalWidth || media.videoWidth;
    const height = media.naturalHeight || media.videoHeight;
    const source = media.getAttribute('src');
    if (!width || !height || !source) return;
    const value = `${width}:${height}`;
    setMediaRatios((old) => old[source] === value ? old : { ...old, [source]: value });
  };
  const ratios = cards.map((card) => card.type === 'audio' ? '16:9' : mediaRatios[card.imageUrl || card.videoUrl] || ratio);
  const sizes = layoutConversationResults(availableWidth, ratios, cards.map((card) => card.type));
  const renderCard = (card, index) => {
      const destination = Object.freeze({ sessionId: turn.sessionId, turnId: turn.id, outputId: card.id, slotIndex: card.cardIndex });
      const call = (name) => actions[name] ? () => actions[name](card, destination) : undefined;
      const { key: cardKey, ...cardProps } = card;
      const common = { ...cardProps, onDelete: call('delete'), onDownload: call('download'), onReEdit: call('reedit'), onSaveToAsset: call('saveToAsset') };
      const wrap = (content) => <div key={cardKey} data-result-slot={index} style={{ width: sizes[index].width, height: sizes[index].height, flexShrink: 0 }}>{content}</div>;
      if (card.status === 'deleted') return wrap( <div key={cardKey} style={{ aspectRatio: ratios[index].replace(':', '/'), width: '100%' }} className="flex items-center justify-center bg-surface-card text-font-size-14 text-text-hint">此结果已删除</div>);
      if (card.type === 'video') return wrap(<CreationVideoResultCard key={cardKey} {...common} displayAspectRatio={(mediaRatios[card.videoUrl] || ratio).replace(':', '/')} onCardClick={call('videoDetail')} onVideoEdit={(label) => { actions.videoDetail?.({ ...card, initialEdit: label }, destination); }} onUseAsFirstFrame={call('firstFrame')} grouped />);
      if (card.type === 'audio') return wrap(<CreationAudioResultCard compactAudio key={cardKey} {...common} playbackKey={cardKey} onSpeed={actions.editAudio ? (options) => actions.editAudio(card, destination, options) : undefined} onTrim={actions.editAudio ? (options) => actions.editAudio(card, destination, options) : undefined} onCardClick={call('audioDetail')} />);
      return wrap(<CreationImageResultCard key={cardKey} {...common} displayAspectRatio={(mediaRatios[card.imageUrl] || ratio).replace(':', '/')} grouped conversationMode onCreateImage={Object.assign(() => {}, { submitEdit: ({ card: source, options }) => {
          if (!actions.editImage) return Promise.reject(new Error('会话图片编辑接口尚未接入'));
          return actions.editImage(source, destination, options);
        } })} onUseAsRef={call('reference')}
        editScope={JSON.stringify(['conversation', turn.sessionId, turn.id, card.id || card.cardIndex])} />);
  };
  const rows = [];
  cards.forEach((card, index) => {
    const row = sizes[index].row;
    (rows[row] ||= []).push(renderCard(card, index));
  });
  return <div ref={containerRef} aria-label="本轮生成结果" onLoadCapture={captureDimensions} onLoadedMetadataCapture={captureDimensions} className="flex w-full flex-col gap-[4px]">
    {rows.map((row, index) => <div key={index} className="flex items-start gap-[4px]">{row}</div>)}
  </div>;
}
