import { useEffect, useRef } from 'react';
import StoryboardFinalizedCard from './StoryboardFinalizedCard';
import { canScrollTimelineInDirection, getHorizontalWheelDelta, getNearestVisibleScrollLeft } from './StoryboardTimelineScroll';

function getStoryboardTimelineCardSize(projectRatio) {
  return String(projectRatio || '').replace(/\s/g, '') === '9:16'
    ? { width: 135, height: 240 }
    : { width: 240, height: 135 };
}

export default function StoryboardFinalizedTimeline({ projectRatio = '16:9', shots = [], finalizedMap = {}, mediaLoadingMap = {}, selectedShotId = null, onSelectShot, onCreate, onPreview, onDownload }) {
  const timelineRef = useRef(null);
  const cardRefs = useRef(new Map());
  const items = shots.map((shot) => ({ shot, media: finalizedMap[shot.id] || null, loading: mediaLoadingMap[shot.id] === true }));
  const cardSize = getStoryboardTimelineCardSize(projectRatio);

  useEffect(() => {
    const timeline = timelineRef.current;
    if (!timeline) return undefined;
    const handleWheel = (event) => {
      if (event.ctrlKey) return;
      const delta = getHorizontalWheelDelta(event);
      if (!canScrollTimelineInDirection(timeline, delta)) return;
      event.preventDefault();
      timeline.scrollLeft += delta;
    };
    timeline.addEventListener('wheel', handleWheel, { passive: false });
    return () => timeline.removeEventListener('wheel', handleWheel);
  }, []);

  useEffect(() => {
    if (!selectedShotId) return;
    const timeline = timelineRef.current;
    const card = cardRefs.current.get(String(selectedShotId));
    const nextScrollLeft = getNearestVisibleScrollLeft(timeline, card);
    if (nextScrollLeft == null) return;
    timeline.scrollTo({ left: nextScrollLeft, behavior: 'smooth' });
  }, [selectedShotId, shots.length]);

  return (
    <div ref={timelineRef} style={{ width: '100%', minWidth: 0, minHeight: `${cardSize.height + 2}px`, padding: '1px', boxSizing: 'border-box', display: 'flex', gap: '10px', overflowX: 'auto', overflowY: 'visible', alignItems: 'center', justifyContent: 'flex-start', overscrollBehaviorX: 'contain' }}>
      {items.map(({ shot, media, loading }, index) => <StoryboardFinalizedCard key={shot.id || `timeline-shot-${shot.number || index + 1}-${index}`} shot={shot} media={media} loading={loading} cardSize={cardSize} selected={selectedShotId === shot.id} cardRef={(node) => { const key = String(shot.id); if (node) cardRefs.current.set(key, node); else cardRefs.current.delete(key); }} onSelect={() => onSelectShot?.(shot.id)} onCreate={() => onCreate?.(shot)} onPreview={onPreview} onDownload={onDownload} />)}
    </div>
  );
}
