/**
 * @file CreationPage.jsx
 *   2026-11-30：DEV会话预览由文件末尾CreationPage分流，旧生命周期在LegacyCreationPage。
 *   2026-11-30：显式传入历史内容范围标识；后续会话接入时替换为账号＋会话，不混入旧历史。
 *   2026-11-06：视频历史首屏/分页过滤已隐藏记录；清空复用后端持久隐藏，明确成功后清缓存，保留资产。
 *   2026-10-30 跨标签任务恢复监听 storage，迟到编号接续轮询；恢复保留原卡片数量。
 * @structure-index：2026-10-21 历史按账号缓存，页面访问和请求代际保护迟到回写。
 *   2026-10-09：选帧查看导航由 viewSavedImage 副作用承接，保存草稿后切到图片并关闭视频详情。
 *
 * ─── 全局常量与工具函数 ─────────────────────────────── L138–L147
 *   FONT / FONT_MEDIUM、图片下载、动画注入
 *   filenameFromPrompt / audioFilenameFromPrompt              utils/creationFilename.js
 *   生成类型到任务轮询类型的适配                     utils/creationTaskAdapter.js
 *   文件类型常量与判断工具                               components/creation/CreationFileUtils.js
 *   历史响应、记录标准化与缓存载荷适配                     utils/creationHistoryAdapter.js
 *   刷新任务快照、占位卡片和轮询结果适配                   utils/creationTaskAdapter.js
 *   视频详情与音频详情字段适配                                    utils/creationDetailAdapter.js / creationAudioDetailAdapter.js
 *
 * ─── 页面入口与状态编排 ──────────────────────────────── L149–L860
 *   LegacyCreationPage 状态、Store、历史缓存和分页                       L149–L333
 *   Session 初始化、刷新任务恢复和收藏动作                           L334–L495
 *   模型能力、参数加载、Tab、批量操作、正式下载和历史清理               L496–L789
 *   useCreationGeneration 生成请求、占位卡和结果写回                  L790–L807
 *   模型入口检查、输入卡渲染和媒体详情回调                            L809–L860
 *   CreationInputCard 已迁移至 components/creation/，页面通过 renderInputCard 显式接入
 *
 * ─── 页面渲染结构 ────────────────────────────────────── L861–L975
 *   CreationPageOverlays（确认弹窗和媒体详情 Portal）         components/creation/CreationPageOverlays.jsx
 *   CreationWorkspace（主体卡片、工具栏和结果/空态组合）       components/creation/CreationWorkspace.jsx
 *   handleBeforeModelOpen / renderInputCard                     页面级显式接线辅助
 *   页面只负责区块组合和显式 renderInputCard 接线
 *
 * ─── 页面级副作用边界 ──────────────────────────────────
 *   历史 API、Session、刷新任务恢复、模型/参数加载、轮询、缓存和 Store 写回均保留在 CreationPage；Toast 展示统一由 GlobalToast 承接；
 *   生成 API、占位卡和生成结果写回由 useCreationGeneration 负责，页面通过显式依赖接入。
 *   CreationResultState 负责结果展示与分页触发；CreationResultData 投影卡片，useCreationResultPrefill 持有回填状态、详情读取和尾帧动作，页面保留生成编排。
 *   CreationEmptyState 只负责空态展示和 CreationInputCard 的显式渲染接线，不调用 API、Store 或生成请求。
 *   CreationInputSurface 只负责输入卡片布局、悬浮反馈和子组件接线，不拥有生成状态或业务副作用。
 *   CreationInputCard（components/creation/）负责提示词、参数、素材 Hook、弹窗接线和生成请求参数组装；不调用页面 API、Store 或缓存。
 *   useCreationInputFiles 负责 files、首尾帧、模型素材上限、文件切换和 Blob URL 生命周期；
 *   useCreationPromptInteraction 负责 contentEditable、@素材标签、光标、粘贴、预填充和失败恢复；CreationInputCard 负责参数状态、素材弹窗和生成参数组装。
 *   useCreationParamsState 负责参数默认值、比例/分辨率兼容联动、模型能力变化后的参数重置和预填充参数回填；不负责生成 API、任务轮询或页面副作用。
 *   creationHistoryAdapter 只负责历史响应解包、记录标准化和缓存载荷裁剪；不调用 API、Store、缓存或 React 状态。
 *   creationTaskAdapter 只负责刷新任务快照、占位 generation 和轮询结果字段适配；不调用 API、Store、缓存、Toast 或 React 状态。
 *   CreationPageOverlays 只负责确认弹窗和视频详情 Portal 的展示组合；下载、删除、收藏和历史清理通过显式回调回到页面。
 *   creationDetailAdapter 只负责视频详情素材字段转换和轻量卡片合并；不调用 API、Store、缓存或 React 状态。
 *   创作下载由页面按卡片记录 ID 调用正式下载接口；直链兼容工具只用于非创作记录。
 *
 * ─── 更新记录 ───────────────────────────────────────────
 *   2026-10-12  删除等待服务端确认，批量逐项确认；失败记录保留，删除互斥。
 *   2026-09-18  下载入口接入全局下载 Toast/进度反馈
 *   2026-09-18  删除已无运行时引用的旧创作页 Toast 展示；反馈统一由 GlobalToast 承接
 *   2026-05-28  初始结构索引建立
 *   2026-07-09  新增清空创作历史按钮及后端持久隐藏接口
 *   2026-07-13  修复创作历史刷新、覆盖和排序问题
 *   2026-07-15  迁移工具栏、提示词编辑、上传区、文件卡片、参数选择器和基础按钮
 *   2026-07-16  迁移图片/配音结果卡、CreationResultState 和 CreationEmptyState；同步为当前真实行号
 *   2026-07-16  迁移真人素材弹窗；页面保留 InputCard 状态、弹窗接线和生成编排
 *   2026-07-16  迁移资产选择与配音选择弹窗接线；页面保留素材状态和生成编排
 *   2026-07-16  提取文件类型、容量和模型素材上限适配纯函数；页面继续保留素材状态与副作用
 *   2026-07-16  抽离 useCreationInputFiles，统一素材状态与 Blob URL 生命周期；页面保留生成编排
 *   2026-07-16  抽离 CreationInputOverlays，统一输入区三个弹窗的显式 props 接线
 *   2026-07-16  抽离 useCreationPromptInteraction，统一提示词编辑、@素材标签、粘贴、预填充和失败恢复
 *   2026-07-16  抽离 useCreationParamsState，统一参数默认值、联动和参数状态
 *   2026-07-16  清理页面入口历史 ESLint 问题，完成定向静态验收并同步当前真实行号
 *   2026-07-16  修复刷新恢复的配音轮询类型、视频重新编辑参考模式/比例回填、配音失败参数恢复和任务计数重复递减
 *   2026-07-16  抽离 creationHistoryAdapter；页面保留历史 API、缓存、分页和 Store 副作用
 *   2026-07-16  抽离 creationTaskAdapter；页面保留轮询、Store、缓存、Toast 和生命周期副作用
 *   2026-07-16  复跑全仓库 lint、构建、架构检查和差异检查；同步当前真实行号与验收边界
 *   2026-07-16  刷新任务恢复增加登录态边界；未登录时保留任务快照，登录后再恢复
 *   2026-07-16  抽离 CreationLoginEmptyState；页面仅通过 onLoginClick 接线，当前实际行数 1886
 *   2026-08-12  新增「音乐」Tab（后端 API/store/分页隔离代码已就绪）
 *               本期暂不上线：隐藏 Tab 栏与类型选择器入口，恢复时取消 CreationTabs/CreationGenTypeSelector 注释
 *               刷新恢复音乐任务走通用任务中心 GET /api/tasks/{task_id}；同步全局活跃计数/type 映射为 audio
 *               刷新恢复音乐任务走通用任务中心 GET /api/tasks/{task_id}；同步全局活跃计数/type 映射为 audio
 *   2026-07-16  抽离 CreationSendButton；页面仅通过显式动作 props 接线，当前实际行数 1748，架构统计 1749
 *   2026-07-16  抽离旧 Toast 展示；当时 Toast 状态和定时器仍由页面持有，并清理重复确认弹窗
 *   2026-07-16  抽离 CreationInputSurface；页面保留 InputCard 状态、参数组装、素材状态和失败恢复，当前实际行数 1584
 *   2026-07-16  抽离 CreationPageOverlays；页面保留删除、清空历史、视频下载/删除/收藏副作用
 *   2026-07-16  抽离 CreationInputCard；页面保留生成 API、任务轮询、缓存、Toast 和 Store 副作用，当前实际行数 1093
 *   2026-07-16  完成未登录创作页基础运行复验；Tab、清空、批量操作和登录弹窗正常，页面日志无项目级错误或警告
 *   2026-07-16  抽离 filenameFromPrompt 至 utils/creationFilename.js；页面保留下载副作用
 *   2026-07-16  抽离 creationDetailAdapter；页面保留详情 API 请求、弹窗状态和错误提示副作用
 *   2026-07-16  统一结果区与空态的模型入口和 InputCard 渲染回调，避免重复接线
 *   2026-07-17  抽离 CreationWorkspace；页面保留状态、副作用和所有显式回调接线
 *   2026-08-17  创作下载统一改用图片/视频/音频正式下载接口，阻止过期令牌响应被保存为媒体文件
 *   2026-07-29  图片创作结果与历史记录按媒体地址去重，避免同图重复展示并保留创作提示词
 *   2026-08-27  HappyHorse 默认子模型统一映射到聚合入口，保持上传限制与生成路由一致
 *   2026-08-27  HappyHorse 缺少 video-edit 子模型时禁止视频参考，避免错误回退路由
 *   2026-08-03  抽离 useCreationGeneration；页面保留生成依赖、计数和区块接线，生成流程行为保持不变
 *   2026-08-07  配音生成接入 600 秒轮询上限、提示词保留和再次点击发送停止前端请求/轮询
 *   2026-08-11  修复不同创作 Tab 的生成禁用状态串扰，输入区按当前创作类型隔离
 *   2026-08-19  新增音频详情状态与回调接线；音色快照和媒体元数据由独立弹窗展示
 *   2026-08-21  音频详情打开后调用 AudioClip 详情接口补全配音参数
 *   2026-09-03  修复创作视频列表与资产库查询口径、视频记录去重规则不一致
 *   2026-09-04  配音详情收藏状态改用详情接口 is_favorite 字段，并同步本地收藏状态
 *   2026-09-04  配音详情高级模式改用详情接口 is_advanced_mode 字段
 *   2026-09-04  修复图片创作任务刷新恢复过早清理快照，支持多次刷新持续轮询
 *   2026-09-21  图片历史每页由 18 条改为 6 条；视频、配音及自动补页行为保持不变
 *   2026-09-24  配音下载命名仅提取正文，过滤情绪、停顿和语气标记
 *   2026-10-20  按账号恢复全部任务编号；未知/损坏记录保留，取消仅停止等待。
 *   2026-10-21  历史缓存按账号隔离；2026-10-23 配置通知刷新可用模型并切新默认，保留页面级副作用编排。
 */
import { lazy, Suspense, useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { getAuthSessionGeneration } from '../api/request';
import { creationHistoryPrefix, createCreationHistoryVisit } from '../utils/CreationHistoryScope';
import { mergeCreationRecoveryResults } from '../utils/CreationRecoveryResults';
import { apiPollCreationTask, apiPollCreationMusicTask, apiGetCreationVideo, apiGetCreationAudio, apiDeleteCreationImage, apiDeleteCreationVideo, apiDeleteCreationAudio, apiToggleImageFavorite, apiToggleVideoFavorite, apiToggleAudioFavorite, apiCreateSession, apiGetSession, apiListCreationImages, apiListCreationVideos, apiListCreationAudios, apiHideCreationHistory, apiDownloadCreationImage, apiDownloadCreationVideo, apiDownloadCreationAudio } from '../api/creation';
import { useCreationStore } from '../stores/creationStore';
import { apiListModels } from '../api/config';
import { subscribeModelConfig } from '../api/ModelConfigEvents';
import { adaptModels, getModelParams } from '../utils/modelAdapter';
import { mergeCreationVideoDetail } from '../utils/creationDetailAdapter';
import { normalizeCreationAudioDetail } from '../utils/creationAudioDetailAdapter';
import {
  buildCreationHistoryCachePayload,
  dedupeCreationHistoryList,
  getCreationHistoryList,
  normalizeCreationHistoryItem,
} from '../utils/creationHistoryAdapter';
import {
  createCreationTaskPlaceholder,
  getCreationTaskType,
  normalizeCreationPendingTask,
  normalizeCreationTaskResult,
} from '../utils/creationTaskAdapter';
import { invalidate, peekCacheEntry, setCache } from '../utils/cache';
import {
  CreationInputCard,
  CreationPageOverlays,
  CreationWorkspace,
  CREATION_TABS,
  useCreationGeneration,
} from '../components/creation';
import { audioFilenameFromPrompt, filenameFromPrompt } from '../utils/creationFilename';
import { downloadBlob } from '../utils/downloadBlob';
import { startDownloadFeedback } from '../utils/downloadFeedback';
import { showGlobalToast } from '../stores/toastStore';
import { creationPendingStore } from '../utils/CreationPendingStore';

const FONT = "'AlibabaPuHuiTi_2_55_Regular','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";
const FONT_MEDIUM = "'AlibabaPuHuiTi_2_65_Medium','Alibaba_PuHuiTi_2.0',system-ui,sans-serif";

// ─── Confirm delete modal ────────────────────────────────────────────────────
// ConfirmDeleteModal 已迁移至 ConfirmDialog 共享组件

// 顶部 Tab、批量操作和清空历史展示层已迁移至 components/creation/CreationToolbar。

// 会话缓存键前缀；实际缓存按账号隔离，会话引用保留在组件内。
const SESSION_KEY = 'miioo_creation_session_id';

function LegacyCreationPage({ ownerId, isLoggedIn, onLoginClick, apiConfigured = true, onShowNoModelNotice }) {  const [activeTab, setActiveTab] = useState('image');
  const visitRef = useRef(null);
  const historyRequestsRef = useRef({});
  const clearingHistoryRef = useRef(null);
  const invalidateHistory = (tab) => {
    historyRequestsRef.current[tab] = null;
    invalidate(creationHistoryPrefix(ownerId, tab), 'local');
    useCreationStore.getState().updateHistoryMeta(tab, { loading: false });
  };
  useLayoutEffect(() => {
    useCreationStore.getState().setAccount(isLoggedIn ? ownerId : null);
    const visit = createCreationHistoryVisit(isLoggedIn ? ownerId : null, getAuthSessionGeneration(),
      () => useCreationStore.getState().ownerId, getAuthSessionGeneration);
    visitRef.current = visit;
    return () => {
      visit.stop();
      // 离页请求不再收尾；重进允许重读同一分页，不留下永久等待。
      if (useCreationStore.getState().ownerId === String(ownerId)) {
        for (const tab of ['image', 'video', 'dubbing']) {
          useCreationStore.getState().updateHistoryMeta(tab, { loading: false });
        }
      }
    };
  }, [isLoggedIn, ownerId]);
  const saveActiveDraftRef = useRef(null);
  const [genType, setGenType] = useState('image');
  const [activeCountByTab, setActiveCountByTab] = useState({ image: 0, video: 0, dubbing: 0, music: 0 });
  const incrementActive = (tab) => setActiveCountByTab(prev => ({ ...prev, [tab]: (prev[tab] || 0) + 1 }));
  const decrementActive = (tab) => setActiveCountByTab(prev => ({ ...prev, [tab]: Math.max(0, (prev[tab] || 0) - 1) }));
  const {
    generationsByTab, addGeneration, deleteCard: storeDeleteCard, deleteGeneration: storeDeleteGeneration, deleteSelectedCards,
    updateCardIds: storeUpdateCardIds, syncFavorites: storeSyncFavorites,
    favorites, toggleFavorite: storeToggleFavorite,
    confirmFavoriteToggle: storeConfirmFavoriteToggle,
    rollbackFavoriteToggle: storeRollbackFavoriteToggle,
    historyMeta, mergeHistoryGenerations, setHistoryPage1, updateHistoryMeta,
    clearHistoryTab,
  } = useCreationStore();
  const generations = generationsByTab[activeTab] ?? [];

  const showToast = (type, message) => {
    showGlobalToast(type, message);
  };


  // Session state for backend persistence
  const sessionIdRef = useRef(null);

  // ── 历史数据加载：页面保留缓存、Store 和请求副作用，字段转换由纯适配工具负责。
  const hydrateHistoryFromCache = useCallback((tab) => {
    if (!visitRef.current?.isCurrent()) return false;
    const cacheKey = `${creationHistoryPrefix(ownerId, tab)}page1`;
    const cacheEntry = peekCacheEntry(cacheKey, 'local');
    if (!cacheEntry?.d) {
      return false;
    }

    const list = getCreationHistoryList(cacheEntry.d);
    const type = (tab === 'dubbing' || tab === 'music') ? 'audio' : tab;
    const normalized = dedupeCreationHistoryList([...list], type).map((item) => normalizeCreationHistoryItem(item, type));
    mergeHistoryGenerations(tab, normalized);

    return true;
  }, [mergeHistoryGenerations, ownerId]);

  const syncHistoryFavorites = useCallback((tab) => {
    const latestGens = useCreationStore.getState().generationsByTab[tab] ?? [];
    const syncItems = [];
    for (const gen of latestGens) {
      for (let i = 0; i < gen.cards.length; i++) {
        const card = gen.cards[i];
        if (card.isFavorite !== undefined) {
          syncItems.push({ key: `${gen.id}-${i}`, isFavorite: card.isFavorite });
        }
      }
    }
    if (syncItems.length > 0) {
      storeSyncFavorites(syncItems);
    }
  }, [storeSyncFavorites]);

  // 拉取一页历史数据，自动填满视口逻辑由 CreationResultState 触发
  const loadHistoryPage = useCallback(async (tab) => {
    const visit = visitRef.current;
    if (!isLoggedIn || tab === 'music' || !visit?.isCurrent()) return;
    const meta = useCreationStore.getState().historyMeta[tab];
    if (meta.loading || !meta.hasMore) {
      return;
    }

    updateHistoryMeta(tab, { loading: true, error: '' });
    const request = {};
    historyRequestsRef.current[tab] = request;
    const isCurrent = () => visit.isCurrent() && historyRequestsRef.current[tab] === request;
    const nextPage = meta.page + 1;
    const PAGE_SIZE = (tab === 'image' || tab === 'video') ? 6 : 18;

    try {
      let list;
      let pageResp;
      const apiMap = {
        image: apiListCreationImages,
        video: apiListCreationVideos,
        dubbing: apiListCreationAudios,
      };
      if (nextPage === 1) {
        const cacheKey = `${creationHistoryPrefix(ownerId, tab)}page1`;
        const cacheEntry = peekCacheEntry(cacheKey, 'local');
        const cacheList = cacheEntry?.d ? getCreationHistoryList(cacheEntry.d) : [];
        // 第 1 页始终向服务端拉取最新数据，再写回本地缓存：
        // 本地缓存只用于「秒开」(hydrateHistoryFromCache)，不能作为权威数据。
        // 否则刚创作完成、但缓存尚未包含的新内容会在刷新后被旧缓存覆盖而「凭空消失」。
        const requestParams = { page: 1, page_size: PAGE_SIZE };
        // 创作历史只读取创作产物并过滤已隐藏记录；资产库独立读取全部资产。
        requestParams.creation_only = true;
        requestParams.exclude_hidden = true;
        // 图片历史不展示或计算总数，跳过后端全量计数；翻页仍以精确 has_more 为准。
        if (tab === 'image') requestParams.include_total = false;
        const networkResp = await apiMap[tab](requestParams);
        if (!isCurrent()) return;
        pageResp = networkResp;
        const resp = tab === 'video' ? buildCreationHistoryCachePayload(tab, networkResp) : networkResp;
        setCache(cacheKey, resp, { medium: 'local' });
        list = getCreationHistoryList(resp);

        const isSameAsHydratedCache = cacheEntry?.d && JSON.stringify(list) === JSON.stringify(cacheList);
        if (isSameAsHydratedCache) {
          const explicitHasMore = networkResp?.has_more ?? networkResp?.hasMore;
          const hasMore = explicitHasMore !== undefined
            ? Boolean(explicitHasMore)
            : list.length >= PAGE_SIZE;
          syncHistoryFavorites(tab);
          updateHistoryMeta(tab, { page: nextPage, hasMore, loading: false, initialized: true });
          return;
        }
      } else {
        const requestParams = { page: nextPage, page_size: PAGE_SIZE };
        requestParams.creation_only = true;
        requestParams.exclude_hidden = true;
        if (tab === 'image') requestParams.include_total = false;
        pageResp = await apiMap[tab](requestParams);
        if (!isCurrent()) return;
        list = getCreationHistoryList(pageResp);
      }

      const type = (tab === 'dubbing' || tab === 'music') ? 'audio' : tab;
      const rawListLength = list.length;
      list = dedupeCreationHistoryList([...list], type);
      const explicitHasMore = pageResp?.has_more ?? pageResp?.hasMore;
      const hasMore = explicitHasMore !== undefined
        ? Boolean(explicitHasMore)
        : rawListLength >= PAGE_SIZE;

      const normalized = list.map((item) => normalizeCreationHistoryItem(item, type));
      if (nextPage === 1) {
        // 第 1 页为权威最新数据：直接覆盖（而非合并），避免 hydrate 旧缓存后再合并导致排序错乱。
        // list 来自服务端、最新在前，反转成 store 约定「越靠后越新」，display 再 reverse 展示最新在最前。
        setHistoryPage1(tab, normalized.reverse());
      } else {
        // 后续页（加载更多 / 自动填满视口）只能合并追加，否则会覆盖已加载的第 1 页内容导致整体错乱。
        mergeHistoryGenerations(tab, normalized);
      }

      // 同步后端收藏状态到本地 favorites Set
      syncHistoryFavorites(tab);

      updateHistoryMeta(tab, { page: nextPage, hasMore, loading: false, initialized: true });
    } catch (err) {
      if (!isCurrent()) return;
      console.error('[CreationPage] 历史数据加载失败:', err);
      updateHistoryMeta(tab, { loading: false, initialized: true, error: '历史记录读取失败，请重试' });
    }
  }, [
    isLoggedIn,
    ownerId,
    mergeHistoryGenerations,
    setHistoryPage1,
    syncHistoryFavorites,
    updateHistoryMeta,
  ]);

  // 登录后 / 切换 tab 时，若当前 tab 未初始化则拉第一页
  useEffect(() => {
    if (!isLoggedIn) return;
    const meta = historyMeta[activeTab];
    if (!meta.initialized && !meta.loading) {
      hydrateHistoryFromCache(activeTab);
      loadHistoryPage(activeTab);
    }
  }, [isLoggedIn, activeTab, historyMeta, generationsByTab, hydrateHistoryFromCache, loadHistoryPage]);

  // Video detail modal state

  // Session init: create or resume backend session when logged in
  // 注意：shot 历史数据现在由 apiListCreationImages/Videos/Audios 提供，不再从 apiListShots 恢复
  useEffect(() => {
    sessionIdRef.current = null;
    if (!isLoggedIn || ownerId == null) return;
    let stopped = false;
    const sessionKey = `${SESSION_KEY}:${ownerId}`;

    const initSession = async () => {
      try {
        let sid;
        try { sid = localStorage.getItem(sessionKey); } catch { /* 会话可仅驻留内存。 */ }
        if (sid) {
          try { await apiGetSession(sid); } catch { return; }
        }
        if (stopped) return;
        if (!sid) {
          const now = new Date();
          const pad = (n) => String(n).padStart(2, '0');
          const title = `创作 - ${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
          const session = await apiCreateSession({ title });
          if (stopped) return;
          sid = session.id;
          sessionIdRef.current = sid;
          localStorage.setItem(sessionKey, sid);
        } else if (sid !== sessionIdRef.current) {
          sessionIdRef.current = sid;
          localStorage.setItem(sessionKey, sid);
        }
      } catch { /* session init fails silently; local-only mode */ }
    };
    initSession();
    return () => { stopped = true; sessionIdRef.current = null; };
  }, [isLoggedIn, ownerId]);

  // 刷新恢复：检测 localStorage 中未完成的创作任务，重建占位卡片并继续轮询（支持图片/视频/配音）
  useEffect(() => {
    // 未登录时保留快照，避免调用需要鉴权的轮询接口；登录后再执行恢复。
    if (!isLoggedIn || ownerId == null) return;
    const controller = new AbortController();
    const visit = visitRef.current;
    const { signal } = controller;
    const waiting = new Map();

    const seen = new Set();
    const resume = () => {
      let pending;
      try {
        pending = creationPendingStore.list(ownerId);
      } catch (error) {
        showToast('error', error.message);
      }
      if (!pending?.length) return;

      pending
        .map(normalizeCreationPendingTask)
        .filter(Boolean)
        .forEach((task) => {
        const { taskId, genId, tab, genType } = task;
        if (seen.has(genId) || creationPendingStore.isActive(ownerId, genId)) return;
        seen.add(genId);
        waiting.set(genId, task);

        // 先删除 store 中可能残留的同 genId 旧条目
        storeDeleteGeneration(tab, genId);

        // 重建占位卡片（按类型生成对应数量的占位）
        addGeneration(tab, createCreationTaskPlaceholder(task));
        incrementActive(genType === 'video' ? 'video' : (genType === 'dubbing' || genType === 'music') ? genType : 'image');

        // 重新轮询
        const ids = task.taskIds || [taskId];
        const pollPromise = Promise.all(ids.map(id => (genType === 'music'
          ? apiPollCreationMusicTask(id, undefined, { signal })
          : apiPollCreationTask(getCreationTaskType(genType), id, undefined, { signal }))
          .catch(error => { if (error.taskFailed) return { failed: true }; throw error; })))
          .then(mergeCreationRecoveryResults);
        pollPromise
          .then((result) => {
            if (signal.aborted || !visit?.isCurrent()) return;
            const { mediaUrls, cardIds, generation } = normalizeCreationTaskResult(result, task);

            if (!mediaUrls.length) {
              showToast('error', '任务结果尚不完整，记录已保留，请勿重复提交');
              storeDeleteGeneration(tab, genId);
              return;
            }
            storeDeleteGeneration(tab, genId);
            addGeneration(tab, generation);
            if (cardIds?.length) storeUpdateCardIds(tab, genId, cardIds);
            try { creationPendingStore.remove(ownerId, genId); }
            catch (error) { showToast('error', error.message); }
            // 新创作完成 → 清除历史缓存，下次刷新时能拿到新数据
            invalidateHistory(tab);
          })
          .catch((err) => {
            if (signal.aborted || !visit?.isCurrent()) return;
            showToast('error', err?.taskFailed ? err.message : '原任务查询暂未完成，记录已保留，可继续创建新任务');
            storeDeleteGeneration(tab, genId);
            if (err.taskFailed) {
              try { creationPendingStore.remove(ownerId, genId); }
              catch (error) { showToast('error', error.message); }
            }
          })
          .finally(() => {
            waiting.delete(genId);
            if (!signal.aborted) decrementActive(genType === 'video' ? 'video' : (genType === 'dubbing' || genType === 'music') ? genType : 'image');
          });
      });
    };
    const onStorage = event => {
      if (event.key?.startsWith('miioo_creation_task:') || event.key === 'miioo_pending_tasks') resume();
    };
    window.addEventListener('storage', onStorage);
    resume();
    return () => {
      window.removeEventListener('storage', onStorage);
      controller.abort();
      for (const task of waiting.values()) {
        if (useCreationStore.getState().ownerId === String(ownerId)) storeDeleteGeneration(task.tab, task.genId);
        decrementActive(task.genType);
      }
    };
  // 快照保留到轮询终态，确保用户再次刷新时仍可恢复任务。
  // 仅在登录状态变化时执行，避免未登录首次挂载消费任务快照。
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, ownerId]);

  

  const [videoDetailModal, setVideoDetailModal] = useState(null);
  const [audioDetailModal, setAudioDetailModal] = useState(null);

  // Toggle favorite with API linkage (optimistic update + rollback on failure)
  function handleToggleFavorite(cardKey) {
    const visit = visitRef.current;
    if (!visit?.isCurrent()) return;
    const wasFav = favorites.has(cardKey);
    // Optimistically update local state first
    storeToggleFavorite(cardKey);
    setAudioDetailModal((current) => current?.key === cardKey
      ? { ...current, favorited: !wasFav, favoriteStatusLoaded: true }
      : current);
    showToast('success', wasFav ? '取消收藏' : '收藏成功');
    // Find the card to get its backend ID and type
    const lastDash = cardKey.lastIndexOf('-');
    const genId = cardKey.slice(0, lastDash);
    const cardIdx = parseInt(cardKey.slice(lastDash + 1));
    const gen = generationsByTab[activeTab]?.find((g) => g.id === genId);
    const card = gen?.cards?.[cardIdx];
    if (card?.id) {
      const apiCall = card.type === 'video'
        ? apiToggleVideoFavorite(card.id, !wasFav)
        : card.type === 'audio'
          ? apiToggleAudioFavorite(card.id)
          : apiToggleImageFavorite(card.id, !wasFav);
      apiCall
        .then(() => { if (visit.isCurrent()) storeConfirmFavoriteToggle(cardKey); })
        .catch(() => {
          if (!visit.isCurrent()) return;
          storeRollbackFavoriteToggle(cardKey);
          setAudioDetailModal((current) => current?.key === cardKey
            ? { ...current, favorited: wasFav, favoriteStatusLoaded: true }
            : current);
        });
    } else {
      storeConfirmFavoriteToggle(cardKey);
    }
  }

  // Models and params are backend-driven; loaded on genType change and model change
  const [modelOptions, setModelOptions] = useState([]);
  const [model, setModel] = useState('');
  const [creationParams, setCreationParams] = useState(null);
  const capabilitiesMapRef = useRef({});
  const [capabilitiesMap, setCapabilitiesMap] = useState({});

  const [batchMode, setBatchMode] = useState(false);
  const [batchDeleteConfirm, setBatchDeleteConfirm] = useState(false);
  const [clearHistoryConfirm, setClearHistoryConfirm] = useState(false);
  const [selected, setSelected] = useState(new Set());

  // Load model list from backend (fallback to local config) when genType changes
  useEffect(() => {
    let cancelled = false;
    let revision = 0;
    const generation = getAuthSessionGeneration();
    const loadModels = async (changed = false) => {
      const request = ++revision;
      const isCurrent = () => !cancelled && request === revision && generation === getAuthSessionGeneration();
      try {
        const models = await apiListModels({ category: genType === 'dubbing' ? 'voice' : genType, fresh: true, availableOnly: true });
        const { modelOptions: opts, capabilitiesMap } = adaptModels(models, genType);
        if (!isCurrent()) return;
        capabilitiesMapRef.current = capabilitiesMap;
        setCapabilitiesMap(capabilitiesMap);
        setModelOptions(opts);
        // 优先使用用户在 API 配置中设置的默认模型（is_default: true），
        // 若未设置则回退到列表第一个
        const defaultFromConfig = Array.isArray(models)
          ? models.find((m) => m.is_default && m.is_enabled && opts.some((o) => o.value === m.model_id || o.sourceModelIds?.includes(m.model_id)))
          : null;
        // 默认项可能是 HappyHorse 的后端子模型。页面必须继续选中聚合入口，
        // 否则模型选择、上传能力和生成路由会落在不同的模型 ID 上。
        const defaultOption = opts.find((option) => (
          option.value === defaultFromConfig?.model_id
          || option.sourceModelIds?.includes(defaultFromConfig?.model_id)
        ));
        setModel(defaultOption?.value ?? opts[0]?.value ?? '');
      } catch {
        if (!isCurrent()) return;
        if (changed) {
          setModelOptions([]);
          setModel('');
          capabilitiesMapRef.current = {};
          setCapabilitiesMap({});
          showGlobalToast('error', '配置已变更，但创作模型刷新失败，请切换创作类型后重试');
          return;
        }
        const { modelOptions: opts, capabilitiesMap } = adaptModels([], genType);
        capabilitiesMapRef.current = capabilitiesMap;
        setCapabilitiesMap(capabilitiesMap);
        setModelOptions(opts);
        setModel(opts[0]?.value ?? '');
      }
    };
    const unsubscribe = subscribeModelConfig(auth => {
      if (auth === generation && generation === getAuthSessionGeneration()) void loadModels(true);
    });
    void loadModels();
    return () => { cancelled = true; unsubscribe(); };
  }, [genType]);

  // Load params when model changes (backend-first, local fallback)
  useEffect(() => {
    if (!model) return;
    const params = getModelParams(genType, model, capabilitiesMapRef.current);
    setCreationParams(params);
  }, [genType, model]);

  // 切换到首尾帧模式的回调
  const handleSwitchToFrameMode = () => {
    if (genType === 'video' && creationParams?.refModes) {
      const frameMode = creationParams.refModes.find((m) => m.value === 'frame');
      if (frameMode) {
        // 这里不需要手动设置 refMode，因为 InputCard 内部会通过 creationParams.defaults 或 refModes[0] 自动设置
        // 但我们需要确保用户看到的是首尾帧模式，所以这里不做任何操作
        // prefillData 中的 firstFrameFile 会在 InputCard 的 useEffect 中被应用
      }
    }
  };

  // Tab 和 genType 完全对应，切一个另一个跟着变
  useEffect(() => {
    const viewSavedImage = () => {
      if (window.location.pathname !== '/workspace/create' || new URLSearchParams(window.location.search).get('tab') !== 'image') return;
      saveActiveDraftRef.current?.();
      setActiveTab('image');
      setGenType('image');
      setBatchMode(false);
      setSelected(new Set());
      setVideoDetailModal(null);
    };
    viewSavedImage();
    window.addEventListener('popstate', viewSavedImage);
    return () => window.removeEventListener('popstate', viewSavedImage);
  }, []);

  const handleTabChange = (tab) => {
    saveActiveDraftRef.current?.();
    setActiveTab(tab);
    setGenType(tab);
    setBatchMode(false);
    setSelected(new Set());
  };
  const handleGenTypeChange = (type) => {
    saveActiveDraftRef.current?.();
    setGenType(type);
    setActiveTab(type);
    setBatchMode(false);
    setSelected(new Set());
  };

  function exitBatch() {
    setBatchMode(false);
    setSelected(new Set());
  }

  function selectAll() {
    const allDoneKeys = [...generations].reverse().flatMap((gen) =>
      gen.cards.map((card, i) => ({
        key: `${gen.id}-${i}`,
        isDone: card.status === 'done' && (!!card.imageUrl || !!card.videoUrl || !!card.audioUrl)
      }))
    ).filter(({ isDone }) => isDone).map(({ key }) => key);
    const isAllSelected = allDoneKeys.length > 0 && allDoneKeys.every((k) => selected.has(k));
    setSelected(isAllSelected ? new Set() : new Set(allDoneKeys));
  }

  const deletePending = useRef(false);
  async function deleteSelected() {
    const visit = visitRef.current;
    if (!visit?.isCurrent()) return;
    if (deletePending.current) return;
    deletePending.current = true;
    const tab = activeTab;
    const successful = new Set();
    const entries = [...selected].map((key) => {
      const lastDash = key.lastIndexOf('-');
      const genId = key.slice(0, lastDash);
      const cardIdx = parseInt(key.slice(lastDash + 1));
      const gen = generationsByTab[activeTab]?.find((g) => g.id === genId);
      const card = gen?.cards?.[cardIdx];
      const cardId = card?.id || card?.audioId;
      return { genId, card, cardId };
    });
    try {
      // 逐项确认，避免批量接口只返回数量时无法识别失败记录。
      const results = [];
      for (const entry of entries) {
        if (!visit.isCurrent()) return;
        try {
          if (entry.cardId) {
            const remove = entry.card.type === 'video' ? apiDeleteCreationVideo : entry.card.type === 'audio' ? apiDeleteCreationAudio : apiDeleteCreationImage;
            await remove(entry.cardId);
          }
          results.push({ status: 'fulfilled' });
        } catch { results.push({ status: 'rejected' }); }
      }
      if (!visit.isCurrent()) return;
      entries.forEach(({ genId, card, cardId }, index) => {
        if (!card || results[index].status !== 'fulfilled') return;
        const current = useCreationStore.getState().generationsByTab[tab]?.find((g) => g.id === genId);
        const cardIndex = current?.cards?.findIndex((item) => cardId ? (item.id || item.audioId) === cardId : item === card) ?? -1;
        if (cardIndex >= 0) successful.add(`${genId}-${cardIndex}`);
      });
      deleteSelectedCards(tab, successful);
      invalidateHistory(tab);
      setSelected(new Set());
      if (results.some((result) => result.status === 'rejected')) showToast('error', '部分删除失败，未删除的卡片已保留，请重新选择后重试');
    } finally {
      deletePending.current = false;
    }
  }

  async function handleDownloadCard(card, providedFeedback) {
    const cardId = card?.id || card?.audioId || card?.backendId;
    if (!cardId) {
      showToast('error', '下载信息尚未同步，请刷新后重试');
      return false;
    }

    const isAudio = card.type === 'audio' || (card.audioUrl && !card.imageUrl && !card.videoUrl);
    const downloadApi = card.type === 'video' || card.videoUrl
      ? apiDownloadCreationVideo
      : isAudio
        ? apiDownloadCreationAudio
        : apiDownloadCreationImage;
    const extension = card.type === 'video' || card.videoUrl ? 'mp4' : isAudio ? 'mp3' : 'png';
    const feedback = providedFeedback || startDownloadFeedback();

    try {
      const blob = await downloadApi(cardId, { onProgress: feedback.setProgress });
      downloadBlob(blob, (isAudio ? audioFilenameFromPrompt : filenameFromPrompt)(card.prompt, extension));
      if (!providedFeedback) await feedback.complete('下载成功');
      return true;
    } catch (error) {
      console.error('[CreationPage] 创作下载失败:', error);
      if (!providedFeedback) await feedback.fail(error?.message || '下载失败，请稍后重试');
      return false;
    }
  }

  async function downloadSelected() {
    const selectedCards = [...generations].reverse().flatMap((gen) =>
      gen.cards
        .map((card, index) => ({ ...card, prompt: gen.prompt, key: `${gen.id}-${index}` }))
        .filter((card) => selected.has(card.key))
    );
    if (selectedCards.length === 0) return;

    const feedback = startDownloadFeedback();
    const results = [];
    for (const card of selectedCards) {
      results.push(await handleDownloadCard(card, feedback));
    }

    const successCount = results.filter(Boolean).length;
    if (successCount === selectedCards.length) {
      await feedback.complete('批量下载成功');
    } else if (successCount > 0) {
      await feedback.complete('部分资产下载成功', 'warning');
    } else {
      await feedback.fail('批量下载失败，请重试');
    }
  }

  function toggleSelect(key) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key); else next.add(key);
      return next;
    });
  }

  const handleDeleteCard = async (genId, cardIdx) => {
    const visit = visitRef.current;
    if (!visit?.isCurrent()) return;
    if (deletePending.current) return;
    deletePending.current = true;
    const tab = activeTab;
    const gen = generationsByTab[activeTab]?.find((g) => g.id === genId);
    const card = gen?.cards?.[cardIdx];
    const cardId = card?.id || card?.audioId;
    try {
    if (cardId) {
      if (card.type === 'video') {
        await apiDeleteCreationVideo(cardId);
      } else if (card.type === 'audio') {
        await apiDeleteCreationAudio(cardId);
      } else {
        await apiDeleteCreationImage(cardId);
      }
    }
    if (!visit.isCurrent()) return;
    const current = useCreationStore.getState().generationsByTab[tab]?.find((g) => g.id === genId);
    const index = current?.cards?.findIndex((item) => cardId ? (item.id || item.audioId) === cardId : item === card) ?? -1;
    if (index >= 0) storeDeleteCard(tab, genId, index);
    invalidateHistory(tab);
    } catch {
      if (visit.isCurrent()) showToast('error', '删除失败，卡片已保留，请重试');
    } finally {
      deletePending.current = false;
    }
  };

  // 清空当前 Tab 的创作历史：调用后端持久隐藏，重置本 Tab 展示与分页，并失效本地缓存
  async function handleClearHistory() {
    const visit = visitRef.current;
    if (!visit?.isCurrent()) return;
    if (clearingHistoryRef.current === visit) return;
    setClearHistoryConfirm(false);
    // 音乐 Tab 暂无后端历史接口（/api/creation/history/hide 仅支持 image/video/dubbing），
    // 仅清空本地展示与缓存，保持与配音等 Tab 的数据隔离。
    if (activeTab === 'music') {
      clearHistoryTab(activeTab);
      invalidateHistory(activeTab);
      showToast('success', '本页创作历史已清空');
      return;
    }
    clearingHistoryRef.current = visit;
    try {
      const res = await apiHideCreationHistory(activeTab);
      if (!visit.isCurrent()) return;
      const hiddenCount = res?.hiddenCount ?? res?.hidden_count ?? 0;
      clearHistoryTab(activeTab);
      invalidateHistory(activeTab);
      if (hiddenCount > 0) {
        showToast('success', `已清空 ${hiddenCount} 条创作历史`);
      } else {
        showToast('success', '本页创作历史已清空');
      }
    } catch (err) {
      if (!visit.isCurrent()) return;
      console.error('[CreationPage] 清空创作历史失败:', err);
      showToast('error', '清空失败，请重试');
    } finally {
      if (clearingHistoryRef.current === visit) clearingHistoryRef.current = null;
    }
  }

  const {
    generateCreation: handleGenerate,
    cancelGeneration,
  } = useCreationGeneration({
    ownerId,
    activeTab,
    isLoggedIn,
    sessionIdRef,
    addGeneration,
    storeDeleteGeneration,
    storeUpdateCardIds,
    incrementActive,
    decrementActive,
    showToast,
  });

  const handleBeforeModelOpen = () => {
    if (!apiConfigured) {
      onShowNoModelNotice?.();
      return false;
    }
    return true;
  };

  const renderInputCard = (inputCardProps) => (
    <CreationInputCard
      {...inputCardProps}
      onRegisterSaveDraft={(saveDraft) => {
        saveActiveDraftRef.current = saveDraft;
      }}
      onCancelGeneration={cancelGeneration}
    />
  );

  const handleVideoCardClick = (card) => {
    setVideoDetailModal(card);
    if (card._needsDetail && card.backendId) {
      apiGetCreationVideo(card.backendId).then((detail) => {
        setVideoDetailModal((prev) => prev ? mergeCreationVideoDetail(prev, detail) : null);
      }).catch((error) => {
        console.warn('[CreationPage] detail modal: failed to fetch video detail', error);
      });
    }
  };

  const handleAudioCardClick = (card) => {
    setAudioDetailModal({
      ...card,
      favorited: favorites.has(card.key),
      favoriteStatusLoaded: false,
    });
    const audioId = card.audioId || card.backendId || card.id;
    if (!audioId) return;
    apiGetCreationAudio(audioId).then((detail) => {
      setAudioDetailModal((current) => {
        const currentAudioId = current?.audioId || current?.backendId || current?.id;
        return current && String(currentAudioId) === String(audioId)
          ? normalizeCreationAudioDetail(detail, current)
          : current;
      });
      if (Object.prototype.hasOwnProperty.call(detail || {}, 'is_favorite')) {
        storeSyncFavorites([{ key: card.key, isFavorite: Boolean(detail.is_favorite) }]);
      }
    }).catch((error) => {
      console.warn('[CreationPage] 获取创作音频详情失败，保留列表详情:', error);
    });
  };

  return (
    /*
     * ┌─ Home.jsx 右侧内容区 ──────────────────────────────────────────────────┐
     * │  flex:1, overflow:hidden, position:relative                           │
     * │                                                                        │
     * │  ┌─ CreationPage 最外层 ──────────────────────────────────────────────┐│
     * │  │  flex column, flex:1, overflow:clip, pb:24px pr:24px              ││
     * │  │                                                                    ││
     * │  │  ┌─ rounded card ───────────────────────────────────────────────┐ ││
     * │  │  │  flex column, flex:1, borderRadius:16px, overflow:clip       │ ││
     * │  │  │                                                               │ ││
     * │  │  │  ┌─ top bar (tabs + batch btn) ──────────────────────────┐   │ ││
     * │  │  │  │  flex row, flex-shrink:0, alignSelf:stretch           │   │ ││
     * │  │  │  └───────────────────────────────────────────────────────┘   │ ││
     * │  │  │                                                               │ ││
     * │  │  │  ┌─ content area ────────────────────────────────────────┐   │ ││
     * │  │  │  │  flex column, flex:1, overflow:clip                   │   │ ││
     * │  │  │  │                                                        │   │ ││
     * │  │  │  │  ┌─ CreationResultState / CreationEmptyState ───────┐ │   │ ││
     * │  │  │  │  │  flex column, flex:1, minHeight:0                │ │   │ ││
     * │  │  │  │  │                                                   │ │   │ ││
     * │  │  │  │  │  ┌─ 图片滚动区 ──────────────────────────────┐   │ │   │ ││
     * │  │  │  │  │  │  flex:1, minHeight:0, overflowY:auto      │   │ │   │ ││
     * │  │  │  │  │  │  图片超出时在此区域内向上滚动              │   │ │   │ ││
     * │  │  │  │  │  └───────────────────────────────────────────┘   │ │   │ ││
     * │  │  │  │  │                                                   │ │   │ ││
     * │  │  │  │  │  ┌─ InputCard ───────────────────────────────┐   │ │   │ ││
     * │  │  │  │  │  │  flexShrink:0，flow 布局，始终在底部       │   │ │   │ ││
     * │  │  │  │  │  └───────────────────────────────────────────┘   │ │   │ ││
     * │  │  │  │  └─────────────────────────────────────────────────┘ │   │ ││
     * │  │  │  └───────────────────────────────────────────────────────┘   │ ││
     * │  │  └─────────────────────────────────────────────────────────────┘ ││
     * │  └────────────────────────────────────────────────────────────────────┘│
     * └────────────────────────────────────────────────────────────────────────┘
     */
    <>
      <CreationPageOverlays
        batchDeleteConfirm={batchDeleteConfirm}
        onBatchDeleteConfirm={() => { setBatchDeleteConfirm(false); deleteSelected(); }}
        onBatchDeleteCancel={() => setBatchDeleteConfirm(false)}
        clearHistoryConfirm={clearHistoryConfirm}
        clearHistoryDescription={activeTab === 'video'
          ? '清空当前账号的全部视频创作历史，包括尚未加载的记录。不会删除资产，视频资产仍可在资产库找到。确定继续吗？'
          : `仅清空当前页（${CREATION_TABS.find((t) => t.key === activeTab)?.label ?? activeTab}）的历史记录，创作资产仍可在资产库找到。确定继续吗？`}
        onClearHistoryConfirm={handleClearHistory}
        onClearHistoryCancel={() => setClearHistoryConfirm(false)}
        videoDetail={videoDetailModal}
        onVideoDetailClose={() => setVideoDetailModal(null)}
        onVideoDetailDownload={() => handleDownloadCard(videoDetailModal)}
        onVideoDetailDelete={() => {
          handleDeleteCard(videoDetailModal.genId, videoDetailModal.cardIndex);
          setVideoDetailModal(null);
        }}
        videoDetailFavorited={videoDetailModal ? favorites.has(videoDetailModal.key) : false}
        onVideoDetailFavorite={() => handleToggleFavorite(videoDetailModal.key)}
        audioDetail={audioDetailModal}
        onAudioDetailClose={() => setAudioDetailModal(null)}
        onAudioDetailDownload={() => handleDownloadCard(audioDetailModal)}
        onAudioDetailDelete={() => {
          handleDeleteCard(audioDetailModal.genId, audioDetailModal.cardIndex);
          setAudioDetailModal(null);
        }}
        audioDetailFavorited={audioDetailModal
          ? audioDetailModal.favoriteStatusLoaded
            ? audioDetailModal.favorited
            : favorites.has(audioDetailModal.key)
          : false}
        onAudioDetailFavorite={() => handleToggleFavorite(audioDetailModal.key)}
      />
      <CreationWorkspace
        isLoggedIn={isLoggedIn}
        onLoginClick={onLoginClick}
        activeTab={activeTab}
        onTabChange={handleTabChange}
        batchMode={batchMode}
        selectedCount={selected.size}
        onEnterBatch={() => setBatchMode(true)}
        onSelectAll={selectAll}
        onDownload={downloadSelected}
        onDelete={() => setBatchDeleteConfirm(true)}
        onCancelBatch={exitBatch}
        onClearHistory={() => setClearHistoryConfirm(true)}
        font={FONT}
        fontMedium={FONT_MEDIUM}
        contentScopeKey={[ownerId, activeTab].join(":")}
        generations={generations}
        onGenerate={handleGenerate}
        genType={genType}
        isGenerating={(activeCountByTab[genType] ?? 0) > 0}
        onGenTypeChange={handleGenTypeChange}
        model={model}
        onModelChange={setModel}
        modelOptions={modelOptions}
        creationParams={creationParams}
        capabilitiesMap={capabilitiesMap}
        onDeleteCard={handleDeleteCard}
        selected={selected}
        onToggleSelect={toggleSelect}
        onSwitchToFrameMode={handleSwitchToFrameMode}
        onVideoCardClick={handleVideoCardClick}
        onAudioCardClick={handleAudioCardClick}
        onDownloadCard={handleDownloadCard}
        favorites={favorites}
        toggleFavorite={handleToggleFavorite}
        showToast={showToast}
        historyLoading={historyMeta[activeTab]?.loading || (isLoggedIn && activeTab !== 'music' && !historyMeta[activeTab]?.initialized)}
        historyError={historyMeta[activeTab]?.error}
        historyHasMore={!historyMeta[activeTab]?.error && historyMeta[activeTab]?.hasMore}
        onLoadMore={() => loadHistoryPage(activeTab)}
        autoFillLimit={activeTab === 'video' ? 2 : Infinity}
        activeCount={activeCountByTab[genType] ?? 0}
        onBeforeModelOpen={handleBeforeModelOpen}
        onCancelGeneration={cancelGeneration}
        renderInputCard={renderInputCard}
      />
    </>
  );
}


const CreationConversationPage = lazy(() => import('./CreationConversationPage'));
const CreationSubmissionPreview = import.meta.env.DEV
  ? lazy(() => import('./CreationSubmissionPreview')) : null;
const CreationConversationPreview = import.meta.env.DEV
  ? lazy(() => import('./CreationConversationPreview')) : null;

// Explicit development preview avoids running legacy history/session effects behind the new layout.
export default function CreationPage(props) {
  if (CreationSubmissionPreview && new URLSearchParams(window.location.search).get('view') === 'conversation-submit') {
    return <Suspense fallback={null}><CreationSubmissionPreview {...props} /></Suspense>;
  }
  if (CreationConversationPreview && new URLSearchParams(window.location.search).get('view') === 'conversation') {
    return <Suspense fallback={null}><CreationConversationPreview {...props} /></Suspense>;
  }
  if (new URLSearchParams(window.location.search).get('view') === 'conversation-live') {
    return <Suspense fallback={null}><CreationConversationPage {...props} /></Suspense>;
  }
  return <LegacyCreationPage {...props} />;
}
