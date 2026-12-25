/**
 * @file CreationAudioDetailModal.jsx
 * @structure-index
 *   辅助工具 L49–L83  操作按钮与时间显示
 *   CreationAudioDetailModal L85–L299  配音记录补查、播放、提示词及历史参数
 * 2026-12-17 按配音任务和原件核对音色快照，详情关闭或切换时取消读取。
 * 2026-12-04：卡片与详情接入整段音频变速弹窗。
 * 2026-12-03：音色名称合并到参数标签；变速复用卡片图标。
 * 2026-12-03：详情波形复用卡片真实音轨组件，并接入详情播放器时钟。
 * 2026-11-03：移除光晕依赖，真实声音柱形动画覆盖左侧区域，保留底部进度跳转。
 * 2026-10-26：音频播放等待不显示像素加载与占位；失败刷新及继续播放保留图标。
 * 2026-10-23 媒体等待、失败及一次联网重载；恢复后点击播放。
 *
 * 独立负责配音结果详情展示、音频播放、波形进度和媒体动作；页面只注入数据与回调。
 * 音色名称以后端返回的音色名称为准。
 * 右侧信息区完整对齐图片详情弹窗，保留配音业务字段和高级提示词预览。
 *   2026-12-18  整段情绪与音频编辑参数按轮次展示。
 */

import { Download } from 'lucide-react';
import DeletedTimeRow from '../DeletedTimeRow';
import CreationAudioSpeedModal from './CreationAudioSpeedModal';
import CreationAudioTrimModal from './CreationAudioTrimModal';
import CreationDetailScrollArea from './CreationDetailScrollArea';
import CreationConversationPromptTags from './CreationConversationPromptTags';
import CreationSaveAssetIcon from './CreationSaveAssetIcon';
import { showGlobalToast } from '../../stores/toastStore';
import CreationDetailEditIcon from './CreationDetailEditIcon';
import CreationAudioEditIcon from './CreationAudioEditIcon';
import { readDubbingRecord } from '../../api/CreationConversationHttp';
import { getAuthSessionGeneration } from '../../api/request';
import { useMediaPlayback } from '../../hooks/useMediaPlayback';
import CreationAudioTrack from './CreationAudioTrack';
import MediaLoadStatus from '../feedback/MediaLoadStatus';
import { useEffect, useRef, useState } from 'react';
import { useModalSize } from '../../utils/useModalSize';
import ConfirmDialog from '../ConfirmDialog';
import CreationDubbingPromptPreview from './CreationDubbingPromptPreview';
import { DeleteIcon, Tooltip } from '../ui';
import { AddToCanvasButton } from '../actions';
import { stopVoicePreview } from '../../utils/voicePreviewPlayer';
import CopyPromptButton from '../ui/CopyPromptButton';

const voiceSources = new Map([
  ['system', '官方音色库'], ['voice_cloning', '我的音色'], ['voice_generation', '我的音色'],
  ['custom', '我的音色'],
]);
const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function PanelAction({ icon, label, onClick, active = false }) {
  const [hovered, setHovered] = useState(false);
  if (label === '保存到资产') return <button type="button" aria-label={label} onClick={onClick}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', height: '34px', flexShrink: 0, boxSizing: 'border-box', padding: '0 12px 0 0', border: 0, borderRadius: '6px', backgroundColor: 'transparent', color: hovered ? '#FFFFFF' : '#FFFFFFCC', cursor: 'pointer', fontFamily: FONT, fontSize: '14px', lineHeight: '16px', letterSpacing: '0.01em', whiteSpace: 'nowrap', transition: 'background-color 0.12s' }}>
    {icon}<span>{label}</span>
  </button>;

  return (
    <Tooltip label={label}>
      <button type="button" aria-label={label} aria-pressed={active} onClick={onClick} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '32px', minWidth: '32px', height: '32px', padding: label === '保存到资产' ? '0 10px' : 0, gap: '8px', color: hovered ? '#FFFFFF' : '#FFFFFFCC', border: 0, borderRadius: '7px', backgroundColor: 'transparent', cursor: 'pointer', transition: 'background-color 0.12s' }}>{label === '删除' ? <DeleteIcon size={16} color={hovered ? '#F75F5F' : '#FFFFFFCC'} /> : icon}{label === '保存到资产' && <span style={{ fontSize: '14px', lineHeight: '16px', whiteSpace: 'nowrap' }}>{label}</span>}</button>
    </Tooltip>
  );
}



function audioTimeParts(value) {
  const tenths = Math.round(value * 10);
  const minutes = Math.floor(tenths / 600);
  const seconds = Math.floor(tenths % 600 / 10);
  const fraction = tenths % 10;
  return { minutes, seconds, suffix: fraction ? `.${fraction}` : '' };
}

function formatTime(value) {
  if (!Number.isFinite(value) || value < 0) return '0:00';
  const { minutes, seconds, suffix } = audioTimeParts(value);
  return `${minutes}:${String(seconds).padStart(2, '0')}${suffix}`;
}

function formatDuration(value) {
  if (!Number.isFinite(value) || value <= 0) return '暂无';
  const { minutes, seconds, suffix } = audioTimeParts(value);
  if (!minutes) return `${seconds}${suffix}s`;
  return `${minutes}m ${String(seconds).padStart(2, '0')}${suffix}s`;
}

function formatCreatedAt(value) {
  if (!value) return '暂无';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (number) => String(number).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

export default function CreationAudioDetailModal({
  onClose,
  audioUrl,
  taskId,
  assetId,
  prompt: originalPrompt,
  voiceSnapshot,
  model = '',
  speed,
  pitch,
  volume,
  advancedEnabled = false,
  voiceName = '',
  voiceId = '',
  voiceOriginLabel = '',
  createdAt = '',
  deletedAt,
  detailActions,
  originalPath,
  onDownload,
  onTrim,
  onSpeed,
  operation, parameters, emotion, edit_type, edit_mode, metadata_json, start_time, end_time,
  onSaveToAsset,
  showSaveToAsset = true,
  onDelete,
  historyMode = false,
  showEditActions = !historyMode && !deletedAt,
  onAddToCanvas,
  showDownload = true,
  showDelete = true,
  deleteTitle = '确认删除',
  deleteDescription = '删除后无法恢复，确定要删除这段配音吗？',
  deleteConfirmText = '确认删除',
}) {
  const { width: modalW, height: modalH, scale: modalScale } = useModalSize(1200, 800, false);
  const generation = getAuthSessionGeneration();
  const [record, setRecord] = useState(null);
  const scope = [generation, taskId, assetId, voiceId].join(':');
  useEffect(() => {
    if (!taskId || !assetId) return;
    const controller = new AbortController();
    readDubbingRecord({ taskId, assetId, voiceId, signal: controller.signal }).then(value => {
      if (!controller.signal.aborted && generation === getAuthSessionGeneration()) setRecord({ scope, value });
    }, error => {
      if (!controller.signal.aborted && error.name !== 'AbortError') console.warn('配音记录读取失败', error.code || error.name);
    });
    return () => controller.abort();
  }, [taskId, assetId, voiceId, generation, scope]);
  const detail = record?.scope === scope ? record.value : null;
  const snapshot = voiceSnapshot || detail?.voiceSnapshot;
  const prompt = originalPrompt || detail?.text || '';
  const audioRef = useRef(null);
  const waveformRef = useRef(null);
  const [trimOpen, setTrimOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const media = useMediaPlayback(audioRef, audioUrl, { autoPlay: !historyMode });
  const isPlaying = media.status === 'playing';
  const [currentTime, setCurrentTime] = useState(0);
  const [audioDuration, setAudioDuration] = useState(0);
  const [playbackVolume, setPlaybackVolume] = useState(0.7);
  const [muted, setMuted] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [promptCopied, setPromptCopied] = useState(false);
  const copyPromptTimerRef = useRef(null);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return undefined;
    const onLoaded = () => setAudioDuration(audio.duration);
    const onTime = () => setCurrentTime(audio.currentTime);

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);

    return () => {
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);

    };
  }, [audioUrl]);

  useEffect(() => {
    stopVoicePreview();
    const reset = () => { setCurrentTime(0); setAudioDuration(0); };
    const audio = audioRef.current;
    audio?.addEventListener('emptied', reset);
    return () => audio?.removeEventListener('emptied', reset);
  }, [audioUrl]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !audioUrl) return undefined;
    audio.volume = playbackVolume;
    audio.muted = muted;
    return undefined;
  }, [playbackVolume, muted, audioUrl]);

  useEffect(() => () => clearTimeout(copyPromptTimerRef.current), []);

  function togglePlay() {
    if (isPlaying || media.status === 'loading') media.pause();
    else { stopVoicePreview(); void media.play(); }
  }

  function seek(event) {
    const audio = audioRef.current;
    const track = waveformRef.current;
    if (!audio || !track || !Number.isFinite(audio.duration)) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
    setCurrentTime(audio.currentTime);
  }

  function handleVolume(event) {
    const rect = event.currentTarget.getBoundingClientRect();
    const next = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    setPlaybackVolume(next);
    setMuted(next === 0);
  }

  const progress = audioDuration > 0 ? Math.min(1, currentTime / audioDuration) : 0;
  return (
    <>
      {speedOpen && <CreationAudioSpeedModal onSave={onSpeed} url={audioUrl} onClose={() => setSpeedOpen(false)} />}
      {trimOpen && <CreationAudioTrimModal onSave={onTrim} url={audioUrl} onClose={() => setTrimOpen(false)} />}
      <div style={{ position: 'fixed', inset: 0, zIndex: historyMode ? 1000 : 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(12px)' }} onClick={onClose}>
        <div style={{ width: modalW, height: modalH, transform: `scale(${modalScale})`, transformOrigin: 'center', display: 'flex', flexDirection: 'column', overflow: 'hidden', borderRadius: '16px', background: '#161616', border: '1px solid #FFFFFF14', boxShadow: '#00000099 -10px 24px 64px' }} onClick={(event) => event.stopPropagation()}>
          <div style={{ height: '64px', padding: '0 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, fontFamily: FONT, color: '#FFFFFF', fontSize: '16px' }}>
            查看详情
            <button type="button" aria-label="关闭" onClick={onClose} style={{ width: '28px', height: '28px', padding: 0, border: 0, borderRadius: '6px', background: 'transparent', color: '#FFFFFF99', fontSize: '20px', cursor: 'pointer' }}>×</button>
          </div>
          <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
            <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minWidth: 0, background: '#0D0D0D' }}>
              <div style={{ position: 'relative', flex: 1, minHeight: 0, overflow: 'hidden' }}>
                <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '32px' }}><div style={{ display: 'flex', width: '100%', maxWidth: '640px', height: '56px' }}><CreationAudioTrack barWidth={3} key={audioUrl} audioRef={audioRef} url={audioUrl} playing={isPlaying} /></div></div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', padding: '14px 16px 16px', background: '#111111', flexShrink: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                  <button type="button" aria-label={isPlaying ? '暂停播放' : '播放'} onClick={togglePlay} style={{ width: '32px', height: '32px', borderRadius: '50%', border: '1px solid #FFFFFF26', background: '#FFFFFF1A', color: '#FFFFFF', cursor: 'pointer', padding: 0 }}>{isPlaying ? 'Ⅱ' : '▶'}</button>
                  <span style={{ minWidth: '58px', flexShrink: 0, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: '#FFFFFF99', fontFamily: FONT, fontSize: '14px' }}>{formatTime(currentTime)}</span>
                  <div ref={waveformRef} role="slider" aria-label="音频进度" aria-valuemin={0} aria-valuemax={audioDuration || 0} aria-valuenow={currentTime} tabIndex={0} onClick={seek} onKeyDown={(event) => { if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key) || !audioDuration) return; event.preventDefault(); const time = event.key === 'Home' ? 0 : event.key === 'End' ? audioDuration : Math.max(0, Math.min(audioDuration, currentTime + (event.key === 'ArrowRight' ? 5 : -5))); if (audioRef.current) audioRef.current.currentTime = time; setCurrentTime(time); }} style={{ flex: 1, padding: '8px 0', cursor: 'pointer' }}><div style={{ height: '3px', borderRadius: '2px', background: '#FFFFFF1F', overflow: 'hidden' }}><div style={{ width: `${progress * 100}%`, height: '100%', background: '#FFFFFFB3' }} /></div></div>
                  <span style={{ minWidth: '58px', flexShrink: 0, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', color: '#FFFFFF66', fontFamily: FONT, fontSize: '14px', textAlign: 'right' }}>{formatTime(audioDuration)}</span>
                  <button type="button" aria-label={muted ? '取消静音' : '静音'} onClick={() => setMuted((value) => !value)} style={{ padding: 0, border: 0, background: 'transparent', color: '#FFFFFF99', cursor: 'pointer', display: 'flex' }}>
                    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3 6H1V10H3L7 13V3L3 6Z" fill="currentColor" />{muted ? <path d="M10 6L14 10M14 6L10 10" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" /> : <path d="M10 5C11.1 6.1 11.1 9.9 10 11M12.5 3C14.7 5.2 14.7 10.8 12.5 13" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />}</svg>
                  </button>
                  <div role="slider" aria-label="音量" onClick={handleVolume} style={{ width: '60px', height: '3px', borderRadius: '2px', background: '#FFFFFF1F', cursor: 'pointer' }}><div style={{ width: `${muted ? 0 : playbackVolume * 100}%`, height: '100%', background: '#FFFFFF99' }} /></div>
                </div>
              </div>
              <MediaLoadStatus visual showLoading={false} {...media} overlay={false} onPause={media.pause} onRetry={media.retry} onPlay={() => { stopVoicePreview(); void media.play(); }} />
              <audio key={audioUrl} ref={audioRef} src={audioUrl} preload="metadata" />
            </div>
            <div style={{ width: '360px', display: 'flex', flexDirection: 'column', minHeight: 0, flexShrink: 0, background: '#161616', borderLeft: '1px solid #FFFFFF0F', color: '#FFFFFF', position: 'relative' }}>
              {!historyMode && !detailActions && <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0, padding: '12px 20px', backgroundColor: '#161616' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {showSaveToAsset && !deletedAt && <PanelAction label="保存到资产" onClick={() => onSaveToAsset ? onSaveToAsset() : showGlobalToast('保存到资产接口尚未接入', 'info')} icon={<CreationSaveAssetIcon />} />}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>{showDownload && <PanelAction label="下载" onClick={onDownload} icon={<Download size={16} />} />}{showDelete && <PanelAction label="删除" onClick={() => setConfirmDelete(true)} icon={<DeleteIcon size={14} />} />}</div>
              </div>}
              {detailActions}
            {!detailActions && <div aria-hidden="true" style={{ height: 1, flexShrink: 0, margin: '0 20px', backgroundColor: 'rgba(255,255,255,0.08)' }} />}
            <CreationDetailScrollArea>

                <section style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '6px 20px 6px', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-start', width: '100%' }}>

                    <CopyPromptButton label="提示词" size={32} iconSize={16}
                      text={prompt}
                      disabled={!prompt}
                      title={promptCopied ? '已复制' : '复制提示词'}
                      onCopy={() => {
                        setPromptCopied(true);
                        clearTimeout(copyPromptTimerRef.current);
                        copyPromptTimerRef.current = setTimeout(() => setPromptCopied(false), 1600);
                      }}
                      onError={(error) => console.warn('[CreationAudioDetailModal] 复制提示词失败:', error)}
                    />
                  </div>
                  <CreationDubbingPromptPreview prompt={prompt} advancedEnabled={advancedEnabled} style={{ fontSize: '14px', lineHeight: '24px', letterSpacing: '0.01em' }} />
                </section>



                <section style={{ padding: '6px 20px 12px' }}>
                  <CreationConversationPromptTags detail timestamp={!deletedAt && createdAt ? formatCreatedAt(createdAt) : null}
                    turn={{ genType: 'dubbing', model, operation, parameters, emotion: emotion ?? detail?.parameters?.emotion, edit_type, edit_mode, metadata_json, start_time, end_time,
                      speed: speed ?? detail?.parameters?.speed, pitch: pitch ?? detail?.parameters?.pitch,
                      volume: volume ?? detail?.parameters?.volume }}
                    extraTags={[snapshot?.name || voiceName, voiceSources.get(snapshot?.source) || voiceOriginLabel,
                      audioDuration ? formatDuration(audioDuration) : null]} />
                </section>
              <DeletedTimeRow originalPath={originalPath} value={deletedAt} createdText={createdAt ? formatCreatedAt(createdAt) : undefined} /></CreationDetailScrollArea>
              {!historyMode && showEditActions && <div className="shrink-0  bg-[#161616] px-[20px] py-[16px]">

                <div className="grid w-full grid-cols-4 gap-[8px]">
                  {['截取', '变速'].map((label) => <button key={label} type="button" aria-label={label} title={label}
                    onClick={() => { if (label === '截取') { audioRef.current?.pause(); setTrimOpen(true); } else { audioRef.current?.pause(); setSpeedOpen(true); } }}
                    className="flex aspect-square min-w-0 cursor-pointer flex-col items-center justify-center gap-[8px] rounded-[6px] border-0 bg-white/5 px-[8px] py-[12px] text-white/80 hover:bg-white/[0.08]">
                    {label === '变速' ? <CreationAudioEditIcon label={label} /> : <CreationDetailEditIcon label={label} />}
                    <span className="text-[14px] leading-[16px]">{label}</span>
                  </button>)}
                </div>
              </div>}
              {historyMode && <div style={{ display: 'flex', justifyContent: 'flex-end', flexShrink: 0, padding: '16px 20px', backgroundColor: '#161616' }}>
                <AddToCanvasButton onClick={onAddToCanvas} />
              </div>}
            </div>
          </div>
        </div>
      </div>
      {!historyMode && confirmDelete && <ConfirmDialog title={deleteTitle} description={deleteDescription} confirmText={deleteConfirmText} onConfirm={() => { setConfirmDelete(false); onDelete?.(); }} onCancel={() => setConfirmDelete(false)} zIndex={1100} />}
    </>
  );
}
