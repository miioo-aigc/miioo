/**
 * @file CreationDubbingVoiceModal.jsx
 * @structure-index
 *
 * ─── 组件职责 ───────────────────────────────────────────────────────
 *   创作配音的选择音色弹窗，以及输入区已选音频参考卡片。
 *   官方/我的音色共用卡片；录音生成任务由会话 Store 管理，按真实克隆状态更新。
 *
 * ─── 数据流 ─────────────────────────────────────────────────────────
 *   弹窗通过 open、onClose、onConfirm 接入 CreationInputCard；
 *   音频参考卡片通过 voiceName、onRemove、onOpenModal 接入输入区。
 *
 * ─── 组件结构 ───────────────────────────────────────────────────────
 *   DubbingVoiceFileCard / ModalCloseIcon / SearchIcon / FilterIcon /
 *   DubbingVoiceFilters / DubbingVoiceCard / DubbingVoiceModal
 *
 * ─── 更新记录 ───────────────────────────────────────────────────────
 *   2026-07-16  从 pages 迁入创作域组件目录，保持音色选择行为不变
 *   2026-08-07  无试听地址的官方音色隐藏耳机按钮，名称和情绪增加中文展示适配
 *   2026-08-07  官方音色 Tab 改为 minimax 官方音色库，移除性别/年龄筛选和情绪副标题
 *   2026-08-07  官方音色卡片名称统一使用 minimax 音色 name 的中文翻译，提交仍使用原始 voice_id
 *   2026-08-11  已选音频参考卡片移除播放按钮，仅保留名称和类型文字
 *   2026-08-11  自定义音色上传复用统一鉴权 API，修复空 Bearer 导致的上传失败
 *   2026-08-11  自定义音色上传失败和格式错误改用创作页 Toast 反馈
 *   2026-08-18  创作配音选择音色弹窗隐藏自定义音色 Tab，保留官方音色和收藏入口
 *   2026-08-18  按新设计稿重构选择音色弹窗，暂以静态音色卡片呈现视觉结构
 *   2026-08-18  按新版设计稿将弹窗尺寸调整为 800 × 600，并收紧内容区控制栏布局
 *   2026-08-18  补齐弹窗按钮、搜索框、Tab 和筛选按钮的本地交互状态
 *   2026-08-18  Tab 切换真实展示官方静态音色与收藏入口，移除设计稿外的列表分页器
 *   2026-08-18  音色卡片抽离为 DubbingVoiceCard
 *   2026-08-18  官方音色接入查询接口，并以官网采集元数据补全展示名称、标签和描述
 *   2026-08-18  新增固定音色筛选区，并使用官网元数据兜底筛选字段
 *   2026-08-18  官方语言筛选优先使用官网元数据，避免接口语言格式差异导致漏查
 *   2026-08-25  官方音色展示字段改为完全使用后端返回值，移除 voice_id 本地静态元数据匹配
 *   2026-08-25  音色筛选项改为根据后端返回字段动态生成
 *   2026-08-25  官方音色收藏接入后端接口，收藏状态和能力以后端返回值为准
 *   2026-08-25  收藏 Tab 改为只筛选展示已收藏的官方音色，不再读取创作音频
 *   2026-08-25  按接口文档统一通过 voice_id 调用官方音色 favorite 接口
 *   2026-08-26  音色试听改为单例播放，关闭弹窗时停止并释放音频
 *   2026-09-01  官方音色弹窗恢复本地缓存，收藏成功后即时更新当前列表并失效旧缓存
 *   2026-08-31  语言筛选固定中文第一，其他语言按英文枚举排序并统一中文展示
 *   2026-08-31  语言与口音筛选选项双向联动，但保留两个独立下拉框
 *   2026-09-04  支持通过 zIndex 覆盖弹窗层级，供台词分配弹窗中的二级音色弹窗置于上层；
 *               截断 Portal 事件冒泡，避免点击音色卡片误关闭外层台词弹窗
 *   2026-09-01  选择音色弹窗每次打开默认展开筛选条件，仍支持手动收起
 *   2026-11-23  列表加载统一青色圆点，首屏居中、追加置底。
 *   2026-11-27  录音任务状态、查询重试、会话隔离与删除竞态保护；新增资料/录音流程。
 */
import ListLoading from '../feedback/ListLoading';
import ConfirmDialog from '../ConfirmDialog';
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { getAuthSessionGeneration } from '../../api/request';
import { getClonePresentation } from '../../utils/VoiceClonePolicy';
import { apiAddVoiceFavorite, apiDeleteCustomVoice, apiGetCustomVoices, apiGetOfficialVoices, apiRemoveVoiceFavorite } from "../../api/voices";
import { useCustomVoiceStore } from '../../stores/customVoiceStore';
import Checkbox from '../Checkbox';
import newVoiceIcon from '../../assets/new-voice.svg';
import { searchOfficialVoices } from './officialVoiceSearch.js';
import CreationNewVoiceModal from './CreationNewVoiceModal';
import { stopVoicePreview } from "../../utils/voicePreviewPlayer";
import { Button } from "../ui/Button";
import { CreationEmptyIconDubbing } from "./CreationEmptyIcons";
import DubbingVoiceCard from "./DubbingVoiceCard";
import DubbingVoiceFilters from "./DubbingVoiceFilters";
import { getLanguageDisplayName, getLanguageFilterOptions } from "./DubbingVoiceLanguage";

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

function ModalCloseIcon({ color = "#FFFFFF" }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.667 2.667L13.333 13.333M2.667 13.333L13.333 2.667" stroke={color} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function SearchIcon({ color = "#FFFFFF99" }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M7 12.667A5.667 5.667 0 1 0 7 1.333a5.667 5.667 0 0 0 0 11.334Z" stroke={color} strokeLinejoin="round" /><path d="m11.074 11.074 2.828 2.828" stroke={color} strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

function FilterIcon({ color = "#FFFFFF" }) {
  return <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2 3h12L9.2 8.606V12.8L6.8 14V8.606L2 3Z" stroke={color} strokeLinejoin="round" /></svg>;
}

function normalizeOfficialVoice(voice) {
  const voiceId = voice.voiceRef || voice.voice_id || voice.voiceId || voice.id;
  const tags = Array.isArray(voice.tags) ? voice.tags.filter(Boolean) : [];

  return {
    id: voiceId,
    name: voice.display_name || voice.displayName || voice.name || "未命名音色",
    mood: voice.style || "官方系统音色",
    tags,
    description: voice.description || "暂无音色描述",
    language: voice.language || "",
    accent: voice.accent || "",
    gender: voice.gender || "",
    ageGroup: voice.age_group || voice.ageGroup || "",
    audioUrl: voice.preview_url || voice.previewUrl || (!voice.is_custom ? voice.source_audio_url || voice.sourceAudioUrl : undefined),
    previewAssetId: voice.preview_asset_id || voice.previewAssetId || null,
    sortOrder: Number(voice.sort_order ?? voice.sortOrder ?? 0),
    source: voice.source_label || voice.sourceLabel || voice.source || voice.provider || voice.provider_name || "MiniMax 官方音色库",
    isFavorite: Boolean(voice.is_favorite ?? voice.isFavorite),
    supportsFavorite: voice.supports_favorite ?? voice.supportsFavorite ?? false,
    cloneStatus: voice.clone_status,
    unavailable: voice.supports_generate === false || (voice.is_custom && voice.clone_status !== 'ready'),
  };
}

function getUniqueValues(voices, getValue) {
  return [...new Set(voices.flatMap((voice) => {
    const value = getValue(voice);
    return Array.isArray(value) ? value : [value];
  }).filter(Boolean))].sort((first, second) => String(first).localeCompare(String(second), "zh-CN"));
}

function VoiceListEmptyState({ message }) {
  return (
    <div style={{ gridColumn: "1 / -1", alignSelf: "stretch", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: "12px", minHeight: "100%" }}>
      <CreationEmptyIconDubbing />
      <span style={{ color: "#FFFFFF66", fontFamily: FONT, fontSize: "14px", lineHeight: "18px", textAlign: "center" }}>{message}</span>
    </div>
  );
}

export function DubbingVoiceFileCard({ voiceName, onRemove, onOpenModal }) {
  const [hovered, setHovered] = useState(false);

  return (
    <div style={{ position: "relative", flexShrink: 0 }} onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <button type="button" onClick={onOpenModal} style={{ display: "flex", alignItems: "center", height: "60px", padding: "0 16px", borderRadius: "8px", background: "#1D1E1E", border: "1px solid #FFFFFF14", cursor: "pointer", outline: "none" }}>
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", minWidth: 0 }}><span style={{ overflow: "hidden", color: "#FFFFFF", fontFamily: FONT, fontSize: "14px", lineHeight: "18px", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{voiceName}</span><span style={{ marginTop: "2px", color: "#FFFFFF66", fontFamily: FONT, fontSize: "12px", lineHeight: "16px" }}>音频参考</span></div>
      </button>
      {hovered && onRemove && <button type="button" onClick={(event) => { event.stopPropagation(); onRemove(); }} aria-label="移除音频参考" style={{ position: "absolute", top: "-6px", right: "-6px", width: "18px", height: "18px", padding: 0, border: "1px solid #FFFFFF14", borderRadius: "50%", background: "#2D2D2D", color: "#FFFFFF99", cursor: "pointer" }}>×</button>}
    </div>
  );
}

export default function DubbingVoiceModal({ open, onClose, onConfirm, showToast, currentVoice, zIndex = 110 }) {
  const jobs = useCustomVoiceStore((state) => state.jobs);
  const submitVoice = useCustomVoiceStore((state) => state.submit);
  const removeJob = useCustomVoiceStore((state) => state.remove);
  const [deletingId, setDeletingId] = useState('');
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [reload, setReload] = useState(0);
  const revision = useRef(0);
  const deletedIds = useRef(new Set());
  const generation = getAuthSessionGeneration();
  const [activeTab, setActiveTab] = useState("official");
  const [hoveredTab, setHoveredTab] = useState("");
  const [searchValue, setSearchValue] = useState("");
  const [officialVoices, setOfficialVoices] = useState([]);
  const [onlyStarred, setOnlyStarred] = useState(false);
  const [newVoiceOpen, setNewVoiceOpen] = useState(false);
  const [officialLoading, setOfficialLoading] = useState(false);
  const [officialError, setOfficialError] = useState("");
  const [selectedVoiceId, setSelectedVoiceId] = useState("");
  const [officialFavoriteIds, setOfficialFavoriteIds] = useState(new Set());
  const [favoriteUpdatingId, setFavoriteUpdatingId] = useState("");
  const [searchHovered, setSearchHovered] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);
  const [filtersVisible, setFiltersVisible] = useState(true);
  const [voiceFilters, setVoiceFilters] = useState({ language: "不限", accent: "不限", gender: "不限", ageGroup: "不限" });
  const [closeHovered, setCloseHovered] = useState(false);
  const [closePressed, setClosePressed] = useState(false);

  useEffect(() => {
    if (!open) return;
    // 弹窗每次打开都从干净的交互状态开始，主体页复用时也不继承创作页上次筛选。
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setActiveTab("official");
    setOnlyStarred(false);
    setNewVoiceOpen(false);
    setDeleteTarget(null);
    setHoveredTab("");
    setSearchValue("");
    setSelectedVoiceId(currentVoice || "");
    setOfficialError("");
    setOfficialFavoriteIds(new Set());
    setFavoriteUpdatingId("");
    setSearchHovered(false);
    setSearchFocused(false);
    setFiltersVisible(true);
    setVoiceFilters({ language: "不限", accent: "不限", gender: "不限", ageGroup: "不限" });
    setCloseHovered(false);
    setClosePressed(false);
  }, [open, currentVoice]);

  useEffect(() => {
    if (!open) return undefined;
    return () => stopVoicePreview();
  }, [open]);

  const handleConfirm = async () => {
    const selectedVoice = visibleVoices.find((voice) => voice.id === selectedVoiceId);
    if (selectedVoice?.unavailable) return;
    if (!selectedVoice) {
      onClose?.();
      return;
    }
    const result = await onConfirm?.(selectedVoice.id, selectedVoice.name, activeTab, selectedVoice.source, selectedVoice);
    if (result !== false) onClose?.();
  };

  const isSearchActive = searchHovered || searchFocused;
  const tabs = [
    { id: "official", label: "官方音色库" },
  ];

  const normalizedSearchValue = searchValue.trim().toLocaleLowerCase("zh-CN");
  const customJobs = jobs.map((job) => {
    const serverVoice = officialVoices.find((voice) => voice.libraryTab === 'custom' && voice.id === job.voice?.voice_id);
    return { ...(job.voice ? normalizeOfficialVoice(job.voice) : {}), ...serverVoice, id: job.voice?.voice_id || job.id, name: job.name, tags: job.tags, description: job.notes, mood: '', libraryTab: 'custom', unavailable: job.submitting || Boolean(job.error) || (serverVoice?.unavailable ?? (job.voice?.clone_status !== 'ready')), generationError: job.error, uncertain: job.uncertain, submitting: job.submitting };
  });
  const tabVoices = [...(activeTab === 'custom' ? customJobs : []), ...officialVoices.filter((voice) => voice.libraryTab === activeTab && !customJobs.some((job) => job.id === voice.id))];
  const candidates = tabVoices.filter((voice) => {
    if (activeTab === 'custom') return !normalizedSearchValue || voice.name.toLocaleLowerCase('zh-CN').includes(normalizedSearchValue);
    const matchesLanguage = voiceFilters.language === "不限"
      || getLanguageDisplayName(voice.language) === getLanguageDisplayName(voiceFilters.language)
      || voice.tags.some((tag) => getLanguageDisplayName(tag) === getLanguageDisplayName(voiceFilters.language));
    const matchesFilters = matchesLanguage
      && (voiceFilters.accent === "不限" || voice.accent === voiceFilters.accent)
      && (voiceFilters.gender === "不限" || voice.gender === voiceFilters.gender)
      && (voiceFilters.ageGroup === "不限" || voice.ageGroup === voiceFilters.ageGroup);

    return matchesFilters;
  });
  const filteredOfficialVoices = activeTab === 'custom' ? candidates : searchOfficialVoices(candidates, officialVoices, normalizedSearchValue);
  const visibleVoices = onlyStarred ? filteredOfficialVoices.filter((voice) => officialFavoriteIds.has(voice.id)) : filteredOfficialVoices;
  const voicesForLanguageOptions = voiceFilters.accent === "不限"
    ? officialVoices
    : officialVoices.filter((voice) => voice.accent === voiceFilters.accent);
  const voicesForAccentOptions = voiceFilters.language === "不限"
    ? officialVoices
    : officialVoices.filter((voice) => (
      getLanguageDisplayName(voice.language) === getLanguageDisplayName(voiceFilters.language)
      || voice.tags.some((tag) => getLanguageDisplayName(tag) === getLanguageDisplayName(voiceFilters.language))
    ));
  const officialFilterOptions = {
    languages: getLanguageFilterOptions(getUniqueValues(voicesForLanguageOptions, (voice) => voice.language)),
    accents: getUniqueValues(voicesForAccentOptions, (voice) => voice.accent),
    genders: getUniqueValues(officialVoices, (voice) => voice.gender),
    ageGroups: getUniqueValues(officialVoices, (voice) => voice.age_group || voice.ageGroup),
  };

  useEffect(() => {
    if (!open) return undefined;

    let cancelled = false;
    const requestRevision = ++revision.current;
    const valid = () => !cancelled && requestRevision === revision.current && generation === getAuthSessionGeneration();
    Promise.resolve().then(() => {
      if (!cancelled) {
        setOfficialLoading(true);
        setOfficialError("");
      }
    });

    (activeTab === 'custom' ? apiGetCustomVoices({ skipCache: true }) : apiGetOfficialVoices({ provider: "minimax" }))
      .then((voices) => {
        if (!valid()) return;
        const normalizedVoices = voices
          .filter((voice) => !deletedIds.current.has(voice.voice_id || voice.id))
          .filter((voice) => voice.voice_id || voice.voiceId || voice.id)
          .filter((voice) => voice.is_enabled !== false && voice.isEnabled !== false && (activeTab === 'custom' || (voice.supports_generate !== false && voice.supportsGenerate !== false)))
          .map((voice) => ({ ...normalizeOfficialVoice(voice), ...(activeTab === 'custom' ? { mood: '' } : {}), libraryTab: activeTab }))
          .sort((first, second) => first.sortOrder - second.sortOrder);
        setOfficialVoices(normalizedVoices);
        setOfficialFavoriteIds(new Set(normalizedVoices.filter((voice) => voice.isFavorite).map((voice) => voice.id)));
      })
      .catch((error) => {
        if (valid()) {
          setOfficialVoices([]);
          setOfficialError(error?.message || "官方音色加载失败，请稍后重试");
        }
      })
      .finally(() => {
        if (valid()) setOfficialLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [open, activeTab, jobs, reload, generation]);

  const waitingForClone = activeTab === 'custom' && tabVoices.some((voice) => voice.unavailable && !voice.submitting && getClonePresentation(voice).waiting);
  useEffect(() => {
    if (!open || !waitingForClone) return undefined;
    let cancelled = false;
    let busy = false;
    const timer = setInterval(async () => {
      if (busy) return;
      busy = true;
      const requestRevision = revision.current;
      try {
        const voices = await apiGetCustomVoices({ skipCache: true });
        if (!cancelled && requestRevision === revision.current && generation === getAuthSessionGeneration()) {
          setOfficialError('');
          setOfficialVoices(voices.filter((voice) => voice.is_enabled !== false && !deletedIds.current.has(voice.voice_id || voice.id)).map((voice) => ({ ...normalizeOfficialVoice(voice), mood: '', libraryTab: 'custom' })));
        }
      } catch { if (!cancelled && requestRevision === revision.current) setOfficialError('状态查询失败，请重试；不会自动重新提交克隆'); }
      finally { busy = false; }
    }, 4000);
    return () => { cancelled = true; clearInterval(timer); };
  }, [open, waitingForClone, activeTab, generation]);

  const handleGenerate = (input) => {
    submitVoice(input);
    setNewVoiceOpen(false);
    setActiveTab('custom');
    setSearchValue('');
    setOnlyStarred(false);
    setSelectedVoiceId('');
  };

  const handleDelete = async (voice) => {
    if (deletingId || voice.submitting) return;
    setDeletingId(voice.id);
    revision.current += 1;
    try {
      if (!voice.generationError) await apiDeleteCustomVoice(voice.id);
      if (generation !== getAuthSessionGeneration()) return;
      deletedIds.current.add(voice.id);
      removeJob(voice.id);
      setOfficialVoices((items) => items.filter((item) => item.id !== voice.id));
      setSelectedVoiceId((id) => id === voice.id ? '' : id);
      stopVoicePreview();
      setDeleteTarget(null);
      showToast?.('success', '已删除音色');
    } catch (error) { showToast?.('error', error.message || '删除音色失败'); }
    finally { setDeletingId(''); setReload((value) => value + 1); }
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setSearchValue("");
    setVoiceFilters({ language: "不限", accent: "不限", gender: "不限", ageGroup: "不限" });
  };

  const handleVoiceSelect = (voice) => {
    if (voice.unavailable) return;
    setSelectedVoiceId((current) => current === voice.id ? "" : voice.id);
  };

  const handleFilterChange = (filterKey, value) => {
    setVoiceFilters((current) => ({ ...current, [filterKey]: value }));
  };

  const handleFavoriteToggle = async (voice) => {
    if (favoriteUpdatingId) return;

    const isFavorited = officialFavoriteIds.has(voice.id);
    setFavoriteUpdatingId(voice.id);
    try {
      if (isFavorited) await apiRemoveVoiceFavorite(voice.id);
      else await apiAddVoiceFavorite(voice.id);

      if (generation !== getAuthSessionGeneration()) return;

      setOfficialFavoriteIds((current) => {
        const next = new Set(current);
        if (isFavorited) next.delete(voice.id);
        else next.add(voice.id);
        return next;
      });
      setOfficialVoices((current) => current.map((item) => (
        item.id === voice.id ? { ...item, isFavorite: !isFavorited } : item
      )));
      if (isFavorited && onlyStarred) {
        setSelectedVoiceId((current) => current === voice.id ? "" : current);
      }
      showToast?.("success", isFavorited ? "已取消星标" : "已添加星标");
    } catch (error) {
      showToast?.("error", error?.message || "星标更新失败，请稍后重试");
    } finally {
      setFavoriteUpdatingId("");
    }
  };

  if (!open) return null;

  return createPortal(
    <div onClick={(event) => event.stopPropagation()} style={{ position: "fixed", inset: 0, zIndex, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(0,0,0,0.5)", backdropFilter: "blur(12px)", WebkitBackdropFilter: "blur(12px)" }}>
<div inert={newVoiceOpen} aria-hidden={newVoiceOpen || undefined} role="dialog" aria-modal={!newVoiceOpen} aria-labelledby="dubbing-voice-modal-title" style={{ width: "min(800px, calc(100vw - 48px))", height: "min(600px, calc(100vh - 48px))", display: newVoiceOpen ? "none" : "flex", flexDirection: "column", overflow: "hidden", border: "1px solid #FFFFFF14", borderRadius: "20px", background: "#161616", boxSizing: "border-box" }}>
        <header style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", padding: "16px 24px", flexShrink: 0, background: "#161616" }}>
          <h2 id="dubbing-voice-modal-title" style={{ flex: 1, margin: 0, color: "#FFFFFF", fontFamily: FONT_MEDIUM, fontSize: "16px", fontWeight: 500, lineHeight: "20px" }}>选择音色</h2>
          <button type="button" onClick={onClose} onMouseEnter={() => setCloseHovered(true)} onMouseLeave={() => { setCloseHovered(false); setClosePressed(false); }} onMouseDown={() => setClosePressed(true)} onMouseUp={() => setClosePressed(false)} aria-label="关闭选择音色弹窗" style={{ width: "16px", height: "16px", display: "flex", alignItems: "center", justifyContent: "center", padding: 0, border: 0, background: "transparent", cursor: "pointer", opacity: closePressed ? 0.6 : 1, transition: "opacity 120ms" }}><ModalCloseIcon color={closeHovered ? "#FFFFFF" : "#FFFFFF99"} /></button>
        </header>
        <main style={{ display: "flex", flexDirection: "column", gap: "16px", minHeight: 0, padding: "8px 24px", flex: 1, background: "#161616", overflow: "hidden" }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexShrink: 0 }}>
            <div role="tablist" aria-label="音色来源" style={{ display: "flex", alignItems: "center", gap: "24px", height: "36px", flex: 1, minWidth: 0 }}>
              {tabs.map((tab) => {
                const isActive = activeTab === tab.id;
                const isHovered = hoveredTab === tab.id;

                return <button key={tab.id} type="button" role="tab" aria-selected={isActive} onClick={() => handleTabChange(tab.id)} onMouseEnter={() => setHoveredTab(tab.id)} onMouseLeave={() => setHoveredTab("")} style={{ height: "36px", padding: 0, border: 0, background: "transparent", color: isActive ? "#FFFFFF" : isHovered ? "#FFFFFFCC" : "#FFFFFF99", cursor: "pointer", fontFamily: isActive ? FONT_MEDIUM : FONT, fontSize: "16px", fontWeight: isActive ? 500 : 400, lineHeight: isActive ? "20px" : "18px", transition: "color 120ms" }}>{tab.label}</button>;
              })}
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "16px", flex: 1, minWidth: 0 }}>
              <div onMouseEnter={() => setSearchHovered(true)} onMouseLeave={() => setSearchHovered(false)} style={{ flex: 1, minWidth: 0, height: "36px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px", padding: "0 12px", border: `1px solid ${searchFocused ? "rgba(45,195,225,0.6)" : isSearchActive ? "#FFFFFF33" : "#FFFFFF14"}`, outline: searchFocused ? "3px solid rgba(45,195,225,0.08)" : "1px solid #00000080", borderRadius: "8px", background: searchFocused ? "rgba(45,195,225,0.04)" : isSearchActive ? "#222222" : "#1D1E1E", boxSizing: "border-box", transition: "background 120ms, border-color 120ms, outline 120ms" }}>
                <input value={searchValue} onChange={(event) => setSearchValue(event.target.value)} onFocus={() => setSearchFocused(true)} onBlur={() => setSearchFocused(false)} placeholder={activeTab === 'custom' ? '输入音色名称，搜索我的音色' : '输入关键词，搜索音色库'} aria-label={activeTab === 'custom' ? '搜索我的音色名称' : '搜索音色库'} style={{ flex: 1, minWidth: 0, padding: 0, border: 0, outline: "none", background: "transparent", color: "#FFFFFF", caretColor: "#2DC3E1", fontFamily: FONT, fontSize: "14px", lineHeight: "18px" }} className="placeholder:text-[#FFFFFF66]" />
                <span style={{ display: "flex", flexShrink: 0 }}><SearchIcon color={searchFocused ? "#FFFFFF" : isSearchActive ? "#FFFFFFCC" : "#FFFFFF99"} /></span>
              </div>
              {activeTab === 'official' && <Button variant="primary" icon={<span style={{ display: "flex", width: "16px", height: "16px", flexShrink: 0 }}><FilterIcon color={filtersVisible ? "#2DC3E1" : "#FFFFFF"} /></span>} iconOnly aria-label={filtersVisible ? "收起音色筛选" : "展开音色筛选"} aria-pressed={filtersVisible} onClick={() => setFiltersVisible((current) => !current)} style={{ width: "36px", height: "36px" }} />}
            </div>
          </div>
          {activeTab === 'official' && filtersVisible && <DubbingVoiceFilters filters={voiceFilters} options={officialFilterOptions} onChange={handleFilterChange} />}
          {officialError && <div role="alert" style={{ display: 'flex', alignItems: 'center', gap: '12px', fontSize: '12px', color: 'var(--color-text-secondary)' }}><span>{officialError}</span><Button variant="link" onClick={() => setReload((value) => value + 1)}>重新查询</Button></div>}
          <div style={{ minHeight: 0, flex: 1 }}>
            {officialLoading && visibleVoices.length === 0 && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}><ListLoading /></div>}
            {!officialLoading && officialError && visibleVoices.length === 0 && <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100%" }}><span style={{ color: "#FFFFFF66", fontFamily: FONT, fontSize: "14px", lineHeight: "18px", textAlign: "center" }}>{officialError}</span></div>}
            {!officialLoading && !officialError && visibleVoices.length === 0 && <div style={{ display: "flex", flexDirection: 'column', gap: '16px', alignItems: "center", justifyContent: "center", height: "100%" }}>
              {activeTab === 'custom' && !searchValue.trim() && !onlyStarred && tabVoices.length === 0 ? <>
                <img src={newVoiceIcon} alt="" width={32} height={32} className="brightness-0 invert opacity-20" />
                <Button variant="accent" onClick={() => setNewVoiceOpen(true)}>＋ 新建音色</Button>
              </> : <VoiceListEmptyState message={searchValue.trim() || (activeTab === 'custom' && onlyStarred) ? "没有匹配的音色" : onlyStarred ? "暂无星标音色" : "暂无音色"} />}
            </div>}
            {visibleVoices.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 1fr)", alignContent: "start", gap: "12px", minHeight: 0, height: "100%", overflowY: "auto", overflowX: "hidden", paddingRight: "4px" }}>
              {activeTab === 'custom' && (
                <button
                  type="button"
                  onClick={() => setNewVoiceOpen(true)}
                  className="flex h-[36px] w-full shrink-0 items-center justify-center gap-[4px] rounded-medium bg-[#FFFFFF0D] px-[16px] text-[#FFFFFF99] transition-colors hover:bg-btn-primary-bg-hover active:bg-btn-primary-bg-active"
                  style={{ border: '1px dashed #FFFFFF1F', fontFamily: FONT }}
                >
                  <span aria-hidden="true" className="text-base/4">＋</span>
                  <span className="text-xs/4">创建音色</span>
                </button>
              )}
              {visibleVoices.map((voice) => <DubbingVoiceCard key={voice.id} voice={voice} selected={selectedVoiceId === voice.id} favorited={officialFavoriteIds.has(voice.id)} favoriteLoading={favoriteUpdatingId === voice.id} onSelect={handleVoiceSelect} onFavoriteToggle={handleFavoriteToggle} onDelete={activeTab === 'custom' ? setDeleteTarget : undefined} deleting={deletingId === voice.id} />)}
            </div>}
          </div>
        </main>
        <footer style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "16px", padding: "10px 24px 16px", flexShrink: 0, background: "#161616" }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginRight: 'auto', color: 'var(--color-text-secondary)', fontSize: '14px', fontFamily: FONT }}>
            <Checkbox checked={onlyStarred} onChange={() => setOnlyStarred((value) => !value)} aria-label="仅显示星标" />
            <span onClick={() => setOnlyStarred((value) => !value)} style={{ cursor: 'pointer' }}>仅显示星标</span>
          </div>
          <Button variant="secondary" onClick={onClose}>取消</Button><Button variant="primary" onClick={handleConfirm}>确认</Button>
        </footer>
      </div>
      {newVoiceOpen && <CreationNewVoiceModal onClose={() => setNewVoiceOpen(false)} onNext={handleGenerate} />}
      {deleteTarget && <ConfirmDialog
        title="删除音色"
        description={`确定删除音色“${deleteTarget.name}”吗？删除后无法恢复。`}
        confirmText="删除"
        cancelText="取消"
        busy={Boolean(deletingId)}
        manageFocus
        zIndex={zIndex + 10}
        onConfirm={() => handleDelete(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
      />}
    </div>,
    document.body,
  );
}
