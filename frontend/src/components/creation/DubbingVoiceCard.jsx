/**
 * @file DubbingVoiceCard.jsx
 * @structure-index
 *   2026-10-26  试听完整状态、旋转等待及刷新；恢复仅重载，保留主动播放。
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   配音选择弹窗中的单张音色卡片，负责选中、试听与收藏的展示及交互。
 *
 * ─── 数据流 ─────────────────────────────────────────────────────────
 *   通过 props 接收音色数据、选中与收藏状态，以及选择和收藏回调。
 *   音频播放通过全局单例播放器管理，保证列表中同时只有一条试听音频。
 *
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-08-18  从 CreationDubbingVoiceModal 抽离音色卡片交互
 *   2026-08-18  优化横向滚动、表面 radio 与标题优先级
 *   2026-08-26  接入全局单例试听播放器，移除卡片级隐藏 audio 实例
 * 当前定义定位：PlayIcon L27；PauseIcon L31；RadioIcon L35；DubbingVoiceCard L39。
 */
import { useEffect, useRef, useState } from "react";
import { getVoicePreviewState, stopVoicePreview, subscribeVoicePreviewState, toggleVoicePreview, retryVoicePreview } from "../../utils/voicePreviewPlayer";
import { LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { FavoriteIcon, Tooltip } from "../ui";
import { getClonePresentation } from '../../utils/VoiceClonePolicy';
import { apiResolveVoicePreview } from '../../api/voices';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function PlayIcon() {
  return <svg width="20" height="20" viewBox="0 0 102.4 102.4" fill="none" aria-hidden="true"><path d="M83.2 47.572 33.706 16.852c-2.774-1.706-6.4.426-6.4 3.626v61.44c0 3.2 3.626 5.334 6.4 3.627l49.28-30.72c2.986-1.494 2.986-5.76.214-7.253Z" fill="#FFFFFFCC" /></svg>;
}

function PauseIcon() {
  return <svg width="20" height="20" viewBox="0 0 20 20" fill="none" aria-hidden="true"><rect x="5" y="4" width="3" height="12" rx="1" fill="#FFFFFFCC" /><rect x="12" y="4" width="3" height="12" rx="1" fill="#FFFFFFCC" /></svg>;
}

function RadioIcon({ selected, hovered }) {
  return <span style={{ width: "16px", height: "16px", display: "flex", alignItems: "center", justifyContent: "center", boxSizing: "border-box", borderRadius: "50%", border: `1px solid ${selected ? "#2DC3E1" : hovered ? "#FFFFFF99" : "#FFFFFF33"}`, outline: "1px solid #00000080", background: selected ? "#2DC3E1" : "#090909", transition: "background 120ms, border-color 120ms" }}>{selected && <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: "#0A0A0A" }} />}</span>;
}

export default function DubbingVoiceCard({ voice, selected = false, favorited = false, favoriteLoading = false, onSelect, onFavoriteToggle, onDelete, deleting = false }) {
  const [hovered, setHovered] = useState(false);
  const [playerHovered, setPlayerHovered] = useState(false);
  const [radioHovered, setRadioHovered] = useState(false);
  const [starHovered, setStarHovered] = useState(false);
  const previewRequest = useRef(null);
  const [resolvedAudioUrl, setResolvedAudioUrl] = useState('');
  const [resolvingPreview, setResolvingPreview] = useState(false);
  const [previewLoadError, setPreviewLoadError] = useState(false);
  const audioUrl = voice.audioUrl || voice.audio_url || voice.previewUrl || voice.preview_url
    || voice.url || resolvedAudioUrl;
  const previewAssetId = voice.previewAssetId || voice.preview_asset_id;
  const previewKey = `${voice.id || voice.voice_id || voice.name}:preview`;
  const [playback, setPlayback] = useState(getVoicePreviewState);
  const status = resolvingPreview ? 'loading' : playback.key === previewKey ? playback.status : 'idle';
  const playing = !resolvingPreview && status === 'playing';
  const clone = getClonePresentation(voice);

  useEffect(() => subscribeVoicePreviewState(setPlayback), []);

  useEffect(() => () => {
    previewRequest.current?.abort();
    previewRequest.current = null;
    stopVoicePreview(previewKey);
  }, [previewKey, previewAssetId]);

  const handlePlayerClick = async (event) => {
    event.stopPropagation();
    if (voice.unavailable) return;
    const current = getVoicePreviewState();
    if (previewRequest.current || resolvingPreview) return;
    if (current.key === previewKey && current.status === 'loading') return;
    const refreshOnly = previewLoadError || (current.key === previewKey && current.status === 'error');
    if (refreshOnly && !previewAssetId) {
      retryVoicePreview(previewKey);
      return;
    }
    const controller = new AbortController();
    previewRequest.current = controller;
    try {
      let playableUrl = audioUrl;
      if (previewAssetId && (!playableUrl || refreshOnly)) {
        setResolvingPreview(true);
        playableUrl = await apiResolveVoicePreview(previewAssetId, { signal: controller.signal });
        if (controller.signal.aborted || previewRequest.current !== controller) return;
        setResolvedAudioUrl(playableUrl);
      }
      if (!playableUrl || controller.signal.aborted) return;
      setPreviewLoadError(false);
      await toggleVoicePreview({ key: previewKey, url: playableUrl, ...(refreshOnly ? { preloadOnly: true } : {}) });
    } catch (error) {
      if (!controller.signal.aborted && error.name !== 'AbortError') setPreviewLoadError(true);
      // 完整状态订阅负责展示失败，不依赖播放承诺结束。
    } finally {
      if (previewRequest.current === controller) {
        previewRequest.current = null;
        setResolvingPreview(false);
      }
    }
  };

  const handleHorizontalWheel = (event) => {
    const container = event.currentTarget;
    const scrollAmount = event.deltaX || event.deltaY;
    if (container.scrollWidth <= container.clientWidth || scrollAmount === 0) return;

    container.scrollLeft += scrollAmount;
  };

  const showRadio = !voice.unavailable && (selected || hovered);

  return (
    <div role="radio" aria-checked={selected} tabIndex={0} onClick={() => onSelect?.(voice)} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); onSelect?.(voice); } }} onMouseEnter={() => setHovered(true)} onMouseLeave={() => { setHovered(false); setRadioHovered(false); setPlayerHovered(false); setStarHovered(false); }} style={{ position: "relative", display: "flex", alignItems: "flex-start", gap: "12px", minWidth: 0, padding: "12px 16px", border: 0, borderRadius: "8px", outline: selected ? "1px solid #2DC3E1" : "none", outlineOffset: "-1px", background: selected ? "linear-gradient(rgba(45,195,225,0.05), rgba(45,195,225,0.05)), #FFFFFF0D" : hovered ? "#FFFFFF1A" : "#FFFFFF0D", boxSizing: "border-box", cursor: "pointer", transition: "background 120ms, outline-color 120ms" }}>
      <button type="button" aria-label={status === 'loading' ? '试听加载中' : status === 'error' || previewLoadError ? '重新加载试听' : playing ? "暂停试听" : "播放试听"} aria-disabled={status === 'loading' || (!audioUrl && !previewAssetId)} aria-busy={status === 'loading'} onClick={handlePlayerClick} onMouseEnter={() => setPlayerHovered(true)} onMouseLeave={() => setPlayerHovered(false)} style={{ alignSelf: "center", width: "40px", height: "40px", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, border: 0, borderRadius: "50%", flexShrink: 0, opacity: !audioUrl && !previewAssetId ? 0.4 : 1, background: playerHovered ? "#FFFFFF14" : "#FFFFFF0D", cursor: "pointer", transition: "background 120ms, opacity 120ms" }}>{status === 'loading' ? <LoaderCircle size={20} className="animate-spin motion-reduce:animate-none" aria-hidden="true" /> : status === 'error' || previewLoadError ? <RefreshCw size={20} aria-hidden="true" /> : playing ? <PauseIcon /> : <PlayIcon />}</button>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: "6px", flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", alignSelf: "stretch", minWidth: 0 }}>
          <span style={{ flex: "0 1 auto", minWidth: 0, overflow: "hidden", color: "#FFFFFF", fontFamily: FONT_MEDIUM, fontSize: "14px", fontWeight: 500, lineHeight: "17px", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{voice.name}</span>
          {voice.mood && <span style={{ flex: "0 1 auto", minWidth: 0, overflow: "hidden", color: "#FFFFFFCC", fontFamily: FONT, fontSize: "14px", fontWeight: 300, lineHeight: "17px", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{voice.mood}</span>}
          <button type="button" aria-label={favorited ? "取消收藏" : "收藏音色"} aria-pressed={favorited} disabled={favoriteLoading} onClick={(event) => { event.stopPropagation(); if (!favoriteLoading) onFavoriteToggle?.(voice); }} onMouseEnter={() => setStarHovered(true)} onMouseLeave={() => setStarHovered(false)} style={{ width: "20px", height: "20px", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, border: 0, borderRadius: "4px", flexShrink: 0, background: starHovered ? "#FFFFFF0D" : "transparent", cursor: favoriteLoading ? "wait" : "pointer", opacity: favoriteLoading ? 0.6 : 1, transition: "background 120ms, opacity 120ms" }}><FavoriteIcon size={16} filled={favorited} color="#FFFFFF99" /></button>
          {voice.unavailable && <span role="status" className={voice.generationError || voice.cloneStatus === 'failed' ? 'text-status-wrong' : 'text-text-accent'} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexShrink: 0, fontSize: '12px', whiteSpace: 'nowrap' }}>
            {clone.waiting && <LoaderCircle size={14} className="animate-spin motion-reduce:animate-none" />}
            {clone.label}
          </span>}
          <span aria-hidden="true" style={{ flex: 1, minWidth: 0 }} />
          {onDelete && (hovered || selected) && <Tooltip label="删除音色" className="!absolute right-[44px] top-[12px]"><button type="button" aria-label={`删除音色${voice.name}`} disabled={deleting || voice.submitting} onClick={(event) => { event.stopPropagation(); onDelete(voice); }} className="text-text-secondary hover:text-text-danger disabled:opacity-40" style={{ width: '20px', height: '20px', padding: 0, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}><Trash2 size={16} /></button></Tooltip>}
        </div>
        <div aria-label="音色标签" onWheel={handleHorizontalWheel} style={{ display: "flex", alignItems: "flex-start", gap: "6px", alignSelf: "stretch", overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none", msOverflowStyle: "none", whiteSpace: "nowrap" }}>{voice.tags.map((tag) => <span key={tag} style={{ display: "flex", alignItems: "center", height: "18px", padding: "0 6px", borderRadius: "4px", flexShrink: 0, background: "#FFFFFF0D", color: "#FFFFFF99", fontFamily: FONT, fontSize: "12px", lineHeight: "16px", whiteSpace: "nowrap" }}>{tag}</span>)}</div>
        <div aria-label="音色描述" onWheel={handleHorizontalWheel} style={{ alignSelf: "stretch", minWidth: 0, overflowX: "auto", overflowY: "hidden", scrollbarWidth: "none", msOverflowStyle: "none", color: "#FFFFFF66", cursor: "default", fontFamily: FONT, fontSize: "12px", lineHeight: "17px", whiteSpace: "nowrap" }}>{voice.description}</div>
      </div>
      {showRadio && <button type="button" aria-label={selected ? "取消选择音色" : "选择音色"} onClick={(event) => { event.stopPropagation(); onSelect?.(voice); }} onMouseEnter={() => setRadioHovered(true)} onMouseLeave={() => setRadioHovered(false)} style={{ position: "absolute", top: "12px", right: "12px", display: "flex", alignItems: "center", justifyContent: "center", width: "20px", height: "20px", padding: "2px", border: 0, borderRadius: "50%", background: "transparent", cursor: "pointer" }}><RadioIcon selected={selected} hovered={radioHovered} /></button>}
    </div>
  );
}
