/**
 * 2026-12-10 初次数据恢复接入统一启动动画，失败结束等待并保留错误入口。
 * 第 01 批：退出失败保留当前界面并提示，不在 finally 伪造退出。
 * 节点展示复用：页面返回前按节点组装，提交后切换操作。
 * @file CanvasPage.jsx
 * 成片占位卡单拖与框选：handleNodesChange 分流临时坐标，导出完成后由正式视频节点接管保存。
 * 连线新建：左右端口均按松手位置加入展开的分组。
 * 剪辑时长探测按素材复用，换源及退出由 CanvasDurationProbes 回收。
 * 画布目录只展示活动画布。
 * 2026-12-21 共享账户用量，裁剪与翻转按节点回执恢复结果。
 * 2026-11-19：整画布保存前同步已迁移文本编辑历史，复用串行队列与幂等操作；页面仅保留会话编排。
 * 2026-11-16：下游拖线落至空白处并打开新增节点菜单时保留连接预览，选择节点或关闭菜单后清理。
 * 2026-11-19：视频及音频生成补传所属项目，供服务端归档画布资产；2026-11-16：生成与编辑绑定真实创作会话及画布身份；结果写回稳定资产后刷新素材。
 * 2026-11-13：持久文本任务接线；准备先保存、刷新恢复、专用取消、服务端历史回填。
 * 2026-11-13：文本节点尺寸拖动纳入单次历史事务，沿用组边界更新。
 * @structure-index 2026-12-17：历史图片失效时按节点结果重新解析运行态素材视图，不写入画布文档或撤销历史。
 *   2026-12-17：进入画布时并行预取视频模型目录，沿用节点缓存。
 *   2026-12-17：回焦同步与冲突合并 L1246；媒体生成前同步手写文本结果。
 *   2026-12-16：文本节点尺寸按帧合并，松手同步最终尺寸。
 *   2026-11-11：移除节点拖动形变与回弹，拖动回调仅保留吸附清理、点击取消和历史事务。
 *   2026-11-11：图片节点一次生成多张后，右上角历史入口旁显示运行态气泡；查看或刷新即消失，不写入画布文档与撤销历史。
 *   2026-11-09：空白右键与展开组右键的「新建节点」二级菜单新增本地上传、从资产库选择，复用双击菜单入口；右键组时新素材归入该组。
 *   2026-11-09：参考能力未加载时按「未知」处理，连线不标红、不拦截，能力回填后再按真实上限判定。
 *   2026-11-06：所有节点统一写回提示词及快照，恢复和导入节点草稿随画布保存。
 *   2026-11-04：左下角节点导航器支持展开浏览、搜索筛选；定位节点时选中并居中，侧拉窗保持展开。
 *   2026-11-04：CanvasSelectionInteraction 统一多选范围框、Shift加选和Ctrl/Command减选；剩一张恢复单选。
 *   2026-11-04：空白双击菜单新增上传与资产库入口，素材从双击位置开始排列；连线与工具栏菜单不变。
 *
 *   2026-11-04：双名称分别编辑，画布管理迁入顶部，底部移除列表入口。
 * ─── 页面编排 ─────────────────────────────────────────────────────
 *   CanvasPage L299；展示数据 L553；保存 L1261；自动保存 L1435；剪辑 L1856；画布 L1871。
 *   2026-12-31 画布会话统一确认保存版本，临时 MP4 和剪映下载交由 ClipDownload 管理。页面保留会话与导出到画布的编排。
 *   2026-11-24：保存接受虚拟认证素材身份；恢复失败保留节点并提示。页面保持既有会话编排，本轮不拆分。
 *   2026-11-06：媒体替换独立单素材分支，上传与素材库均复核目标会话/节点，普通导入和参考流程保持原语义。
 *   2026-11-06：统一结果切换、节点级任务操作保护、文本结果历史、直接上游更新标识及复制/导入历史预览恢复。
 *   2026-10-27：保存失败复用带下载操作的提示，点击时导出最新草稿。
 *   2026-10-27：顶部云上传图标接入真实保存开始、成功、失败；旧请求不覆盖新改动。
 *   2026-10-27：上传整批完成统一提示，保存失败独立反馈；保留页面级会话与上传回填编排。
 *   2026-10-26：参考入口复用后台上传；上传与生成复用请求，迟到回填校验会话和素材身份。
 *   2026-10-21：素材恢复支持合法相对地址，复用媒体地址归一化；可用素材缺有效地址则停止加载并禁止保存，不静默变空节点。
 *   2026-10-21：上传与资产选择动作在节点渲染时统一注入，刷新恢复节点不再依赖新建时绑定。
 *   2026-10-21：CanvasTextEditor / UseCanvasTextEditor 编排800×800专注富文本编辑，原生模态隔离背景，保存独立历史；页面保留文档/历史/生成任务编排，编辑UI与草稿会话独立。
 *   2026-10-22：展开组右键复用新建节点二级菜单，按右键坐标归入当前组；折叠组不显示此入口。
 *   2026-10-21：空白右键复用节点动作菜单；新建节点二级菜单、撤销/重做；新建/粘贴固定右键坐标，清空仅有任务时确认。
 *   2026-10-21：正式项目详情及项目改名接线，项目名与画布名独立；加载及改名校验账号会话。
 *   2026-10-20：正式 records 文档读写、分批素材恢复及会话内幂等串行保存；加载失败禁止保存，分享复制不依赖保存。
 *   2026-10-19：UseCanvasSnapping 编排可选网格/边缘吸附，CanvasSnapGuides 显示辅助线；正文边界排除输入框，CanvasGrid 统一网格坐标；2026-11-03：CanvasGridBackground 在低缩放时平滑隐藏网点。
 *
 * ─── 页面区块 ────────────────────────────────────────────────────
 *   CanvasProjectHeader components/canvas；正式新建项目由首页回调，项目改名持久化。删除接入撤销，仅运行/排队任务确认。
 *   CanvasUserMenu      components/canvas；右上角用户信息与菜单
 *   CanvasCenterPrompt  components/canvas；中央空态提示
 *   CanvasToolbar       components/canvas；底部画布工具栏；2026-10-10 文本节点更多入口复用右键菜单，仅选当前卡片。
 *   CanvasMediaPreview  components/canvas；2026-10-10 图片/视频双击打开悬浮预览，视频接续进度；固定关闭按钮与模糊遮罩。
 *   CanvasMiniMap       components/canvas；双层背景的交互预览地图；2026-10-19：经用户确认使用官方配置隐藏画部署名，保留许可证及开发环境提醒。
 *   CanvasNodeNavigator components/canvas；左下角默认收起，展开为搜索、类型筛选、分组浏览侧拉窗；定位节点时保持展开。
 *
 * ─── 业务边界 ─── 2026-10-15：堆叠拖动坐标转换回展开布局坐标，双击点作为堆叠中心；2026-10-19：所有工具启用中键平移，保留左键行为。
 *   2026-10-14：UseCanvasList 接通同项目列表、新增、切换与重命名；2026-10-19 增加副本切换与归档后导航；切换先保存，失败保留当前画布。
 *   2026-10-10：图片、视频、音频共用工具栏；CanvasVideoEditor 复用四项编辑弹窗，后台结果新增对应媒体节点并保留源节点。
 *   2026-10-09：名称双击原地重命名接入历史，右键与快捷键弹窗保留；组合双击切换、展开平滑聚焦。
 *   2026-10-21：节点/连线/视口停止编辑1秒后自动保存，UseCanvasAutosave 管理防抖与离开保护；保存失败不清未保存状态，待手验。
 *   2026-10-13：初始化仅依赖画布编号与稳定 setNodes，避免 history 包装对象变化导致重复加载；不调整上传流程。
 *   2026-10-08：音频文本按连线顺序追加；音频任务独立编排，请求前建立结果节点及直连素材关系。
 *   2026-09-28：UseCanvasReferences 编排参考图及文本到音频连线，连接时单次导入正文。
 *   2026-09-24：空白面板使用标准双击事件打开菜单，关闭默认双击缩放。
 *   2026-10-14：工具栏新增在内容最右侧放置，空画布居中；保持缩放并平滑聚焦。其他创建入口位置不变。
 *   2026-09-24：节点模型选择保存为本地草稿；文本模型加载由节点外壳负责。
 *   2026-09-28：视频卡片及参考入口支持三类媒体，按真实素材类型回填；其他节点仍按类型筛选。
 *   2026-10-12：视频节点上传混合素材时，视频填充当前节点，图片/音频及多余视频创建为上游输入节点。
 *   2026-09-28：新增节点按当前同类型最大序号加1，编号由画布工具统一处理。
 *   2026-09-29：连接端口拆分为贴边真实锚点与 44px 独立命中层；只高亮当前悬停的合法目标卡片。
 *   2026-09-28：接入捏合、框选、修饰键多选和真正组合；组合交互与几何计算独立维护。
 *   2026-09-28：接入历史（2026-10-21 上限调整为50步）及5任务并发；拖动和删除按事务记录，发送取消延迟选中。
 *   2026-09-29：触控板双指捏合缩放，双指自由方向滚动画布；输入区域继续隔离画布滚动。
 *   2026-09-29：图片参考按模型 max_reference_images 能力允许图片连线；达到上限时拒绝并提示（2026-11-09 起未声明能力不再拒绝）。
 *   2026-09-30：左侧端口支持反向拖拽，为当前节点添加上游节点；复用统一连接校验和新增节点菜单。
 *   2026-09-30：反向连线预览改用画布容器坐标，补充指针取消、失焦、Esc 和鼠标左键生命周期清理。
 *   2026-10-08：移除空画布中央四个操作按钮，保留空态提示与底部工具栏。
 *   2026-10-08：连线拖拽目标区分可连接与不可连接状态，分别反馈蓝色和红色描边。
 *   2026-10-08：左侧拖拽优先添加上游，不合法时校验反向输出；手动接线与拖线新建统一触发一次流光。
 *   2026-10-08：工具栏资产批量导入当前视口并合并历史；V/H 工具切换隔离编辑和弹窗。
 *   2026-10-09：资产与本地文件多选，填充首项并创建其余节点；参考批量校验，整批撤销。
 *   2026-10-09：工具栏批量导入整块避让并聚焦，批量操作保留原输入框状态；媒体预读尺寸，按实际卡片边界排列及聚焦。
 *   2026-12-16：媒体按画布串行受理、节点独立生成；刷新按执行编号恢复动画。
 */
import { usePageNodes } from '../components/canvas/UsePageNodes';
import { createDurationProbes } from '../components/canvas/CanvasDurationProbes';
import { resolveVideoOnce } from '../components/canvas/CanvasVideoRecovery';
import { certificationMessage } from '../utils/videoCertification.js';
import { needsCanvasVideoCertification } from '../components/canvas/CanvasVideoCertification.js';
import CertificationDialog from '../components/ConfirmDialog';
import { apiListModels } from '../api/config';
import { followCanvasExecutions, syncRecoveredMedia, isRecoveredMedia } from '../components/canvas/CanvasExecutionRecovery.js';
import { createVideoTasks } from '../components/canvas/CanvasVideoTasks.js';
import { apiGetCanvasRun, apiGetCanvasRuns, apiSubmitCanvasExecution, apiRecoverCanvasRun } from '../api/canvas.js';
import { ClipOutput, ClipSourceEdge } from '../components/canvas/ClipOutput.jsx';
import { guardNode } from '../components/canvas/GuardCanvasNode';
import { loadCanvasStage } from '../components/canvas/CanvasLoadGuard';
import { changeClipPreviews, createClipPositions, mergeClipJob, presentClipJobs } from '../components/canvas/ClipExports';
import { createClipExports } from '../components/canvas/ClipExports.js';
import { saveCanvasSelection } from '../components/canvas/CanvasSelectionPersistence.js';
import { pendingMediaResults, syncMediaResults } from '../components/canvas/CanvasUploadHistory.js';
import { appendImportedCanvasResult } from '../api/canvas.js';
import { useStartupLoading } from '../components/feedback/UseStartupLoading';
import { getCanvasUpstreamUpdates } from '../components/canvas/CanvasUpstreamUpdates';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import CanvasTextEditor from '../components/canvas/CanvasTextEditor';
import { syncCanvasTextEdits } from '../components/canvas/CanvasTextEdits';
import * as canvasTextApi from '../api/CanvasTextSubmissions';
import { useCanvasTextEditor } from '../components/canvas/UseCanvasTextEditor';
import { useCanvasAutosave } from '../components/canvas/UseCanvasAutosave';
import { awaitingCanvasSubmission } from '../components/canvas/CanvasAutosave.js';
import CanvasGridBackground from '../components/canvas/CanvasGridBackground';
import { useCanvasSnapping } from '../components/canvas/UseCanvasSnapping';
import CanvasSnapGuides from '../components/canvas/CanvasSnapGuides';
import { getCanvasAssetNodeSize, prepareCanvasMediaAsset } from '../components/canvas/CanvasMediaSize';
import { applyNodeChanges, getBezierPath, PanOnScrollMode, ViewportPortal, useNodesInitialized, useReactFlow, useStore as useFlowStore } from '@xyflow/react';
import CanvasFlow from '../components/canvas/CanvasFlow';
import { indexCanvasJobs } from '../components/canvas/CanvasPerformance';
import { finishExampleNotice } from '../components/home/ExampleNotice';
import './CanvasOpening.css';
import CanvasMiniMap from '../components/canvas/CanvasMiniMap';
import { X } from 'lucide-react';
import { showGlobalToast } from '../stores/toastStore';
import '@xyflow/react/dist/style.css';
import { apiCanvasNodeResults, canvasDocumentForSave, apiGetCanvasDocument, apiUpdateCanvasDocument, apiResolveCanvasAssetViews } from '../api/canvas';
import { ensureCanvasImageAsset, uploadCanvasAsset } from '../api/canvasAssets';
import { apiGetCurrentUser } from '../api/user';
import { apiReadCanvasProject, apiRenameCanvasProject } from '../api/CanvasProjects';
import { useCanvasCover } from '../components/canvas/UseCanvasCover';
import { projectRemoteOutputs, restoreCanvasOutputs } from '../components/canvas/CanvasOutputRecovery.js';
import { getAuthSessionGeneration } from '../api/request';
import { apiLogout, clearTokens } from '../api/auth';
import CanvasCenterPrompt from '../components/canvas/CanvasCenterPrompt';
import CanvasProjectHeader from '../components/canvas/CanvasProjectHeader';
import CanvasFileInput from '../components/canvas/CanvasFileInput';
import { useCanvasFileActions } from '../components/canvas/UseCanvasFileActions';
import CanvasToolbar from '../components/canvas/CanvasToolbar';
import CanvasSearchModal from '../components/canvas/CanvasSearchModal';
import CanvasGenerationHistory from '../components/canvas/CanvasGenerationHistory';
import CanvasNodeNavigator from '../components/canvas/CanvasNodeNavigator';
import { useCanvasSearch } from '../components/canvas/UseCanvasSearch';
import CanvasUserMenu from '../components/canvas/CanvasUserMenu';
import { restoreExampleNode } from '../components/canvas/CanvasExample';
import { LoginButton } from '../components/home/HomeHeaderActions';
import AssetPickerModal from '../components/AssetPickerModal';
import { ClipContext } from '../components/canvas/ClipCanvasNode';
import { mediaSeconds } from '../components/canvas/ClipProject';
import { lazy, Suspense } from 'react';
const ClipWorkspace = lazy(() => import('../components/canvas/ClipWorkspace'));
const clipLoadingView = <div role="status" className="fixed inset-0 z-[100] grid place-items-center bg-[#121212] text-[14px] text-text-hint">正在加载剪辑…</div>;
import ProfileModal from '../components/ProfileModal';
import { applyCanvasAsset, commitCanvasMediaOutput, finishCanvasPendingUpload, getCanvasPermanentAssetId, planCanvasAssetImport, toCanvasAsset } from '../components/canvas/CanvasAssets';
import { beginCanvasReplacement, createCanvasReplacementPending, createCanvasReplacementSnapshot, isCanvasReplacementTargetCurrent, validateCanvasAssetReplacement } from '../components/canvas/CanvasAssetReplace.js';
import { getCanvasToolShortcut } from '../components/canvas/CanvasToolShortcuts';
import { addCanvasReference, getCanvasReferenceNodePosition } from '../components/canvas/CanvasReferences';
import { planCanvasReferenceBatch } from '../components/canvas/CanvasReferenceBatch';
import { getCanvasImportBounds, getCanvasToolbarNodePosition, getCanvasViewportCenterNodePosition, preserveCanvasImportPanels } from '../components/canvas/CanvasImportLayout';
import { getCanvasMediaAccept, getCanvasMediaFileType } from '../components/canvas/CanvasLocalMedia';
import { useCanvasReferences } from '../components/canvas/UseCanvasReferences';
import { useCanvasGrouping } from '../components/canvas/UseCanvasGrouping';
import { useCanvasTextGeneration } from '../components/canvas/UseCanvasTextGeneration';
import { useCanvasImageGeneration } from '../components/canvas/UseCanvasImageGeneration';
import { useCanvasVideoGeneration } from '../components/canvas/UseCanvasVideoGeneration';
import { useCanvasHistory } from '../components/canvas/UseCanvasHistory';
import { fitCanvasGroups, setCanvasSelection } from '../components/canvas/CanvasGroups';
import { CanvasNodeAddMenu, CANVAS_NODE_MENU_ITEMS, canvasNodeTypes, createCanvasNode, appendCanvasNode, getCanvasNodeMenuPosition, updateSelectedNode } from '../components/canvas';
import CanvasConnectionEdge from '../components/canvas/CanvasConnectionEdge';
import { useCanvasAudioGeneration } from '../components/canvas/UseCanvasAudioGeneration';
import { resolveCanvasLeftConnection } from '../components/canvas/CanvasLeftConnection';
import { useCanvasNodeActions } from '../components/canvas/UseCanvasNodeActions';
import { getCanvasStackPresentation, restoreCanvasStackPositionChange } from '../components/canvas/CanvasNodeActions';
import CanvasNodeActionOverlays from '../components/canvas/CanvasNodeActionOverlays';
import CanvasSelectionToolbar from '../components/canvas/CanvasSelectionToolbar';
import CanvasSelectionInteraction from '../components/canvas/CanvasSelectionInteraction';
import CanvasMediaPreview from '../components/canvas/CanvasMediaPreview';
import CanvasImageEditor from '../components/canvas/CanvasImageEditor';
import { useCanvasImageEdits } from '../components/canvas/UseCanvasImageEdits';
import { useCanvasVideoEdits } from '../components/canvas/UseCanvasVideoEdits';
import CanvasVideoEditor from '../components/canvas/CanvasVideoEditor';
import { getCanvasUnavailableAssetIds, readCanvasDocument, removeUnavailableCanvasReferences, serializeCanvasDocument } from '../components/canvas/CanvasDocument';
import { resolveCanvasDocumentAssets } from '../components/canvas/CanvasAssetResolver';
import { createCanvasResultMediaRetry } from '../components/canvas/CanvasResultMediaRetry.js';
import { normalizeImageUrl } from '../utils/imageUrl';
import { PROVIDER_CREDENTIAL_CHANGED_EVENT } from '../utils/providerCredentialEvents.js';
import { createCanvasSaveSession } from '../components/canvas/CanvasSaveSession';
import { useCanvasList } from '../components/canvas/UseCanvasList';
import { selectCanvasNodeOutput, commitCanvasNodeOutput } from '../components/canvas/CanvasResultMutations.js';
import { guardCanvasNodeChanges, getCanvasOperationLocks, mergeCanvasResolvedAssetViews } from '../components/canvas/CanvasOperationGuards.js';
import { filterCanvasGenerationSources, getCanvasGenerationImportAsset } from '../utils/canvasGenerationHistoryAdapter';
// 浏览器 click 先于 dblclick 触发；保留极短窗口，避免双击时先展开创作框。
const CANVAS_SINGLE_CLICK_DELAY = 200;
const CANVAS_EDGE_TYPES = { canvasConnection: CanvasConnectionEdge, clipSource: ClipSourceEdge };
const DISPLAY_NODE_TYPES = {...canvasNodeTypes, clipOutput:guardNode(ClipOutput)};
const CANVAS_DOWNSTREAM_TYPES = {
  text: ['text', 'image', 'video', 'audio', 'clip'],
  image: ['image', 'video', 'clip'],
  video: ['video', 'clip'],
  audio: ['video', 'clip'],
};

function ExampleInitialView({ onFit }) {
  const ready = useNodesInitialized();
  const flow = useReactFlow();
  const width = useFlowStore(state => state.width);
  const height = useFlowStore(state => state.height);
  useLayoutEffect(() => {
    if (!ready || !width || !height) return;
    const visible = flow.getNodes().filter(node => !node.hidden);
    if (!visible.length) return;
    const bounds = flow.getNodesBounds(visible);
    const availableWidth = Math.min(width * 0.8, Math.max(width - 96, width / 2));
    const availableHeight = Math.min(height * 0.8, Math.max(height - 192, height / 2));
    const zoom = Math.max(0.001, Math.min(1, availableWidth / bounds.width, availableHeight / bounds.height));
    onFit({ x: width / 2 - (bounds.x + bounds.width / 2) * zoom,
      y: height / 2 - (bounds.y + bounds.height / 2) * zoom, zoom });
  }, [ready, flow, width, height, onFit]);
  return null;
}

function prepareOpeningPreview(source, pendingResults) {
  // 首屏尚未测量节点，用占位卡片的实际尺寸计算组边界，不改写原文档。
  const dimension = (value, fallback) => {
    const size = parseFloat(value);
    return Number.isFinite(size) && size > 0 ? size : fallback;
  };
  const nodes = fitCanvasGroups(source.map(node => node.type === 'canvasGroup' ? node : {
    ...node,
    width: dimension(node.width || node.measured?.width || node.style?.width || node.data.width, 320),
    height: dimension(node.height || node.measured?.height || node.style?.height || node.data.height, 180),
  }));
  const byId = new Map(nodes.map(node => [node.id, node]));
  const sweepIds = new Set();
  const preview = nodes.map(node => {
    let { x, y } = node.position;
    let root = node;
    let hidden = node.hidden;
    const seen = new Set([node.id]);
    // Group members use parent-relative coordinates; the preview portal is flat.
    while (byId.has(root.parentId) && !seen.has(root.parentId)) {
      root = byId.get(root.parentId);
      seen.add(root.id);
      hidden ||= root.hidden;
      x += root.position.x;
      y += root.position.y;
    }
    if (!hidden && ['image', 'video', 'audio'].includes(node.type)
      && !node.data.assetUnavailable && !node.data.generating && !node.data.generationError
      && (node.data.assetId || node.data.liveMaterialAssetId || node.data.asset?.asset_id || pendingResults.has(node.id))) {
      sweepIds.add(root.id);
    }
    return { ...node, hidden, position: { x, y } };
  });
  return { nodes: preview, sweepIds };
}

function getCanvasUpstreamTypes(targetType) {
  return Object.entries(CANVAS_DOWNSTREAM_TYPES)
    .filter(([, targetTypes]) => targetTypes.includes(targetType))
    .map(([sourceType]) => sourceType);
}

function getPortCenter(nodeId, position, containerRect) {
  const nodeElement = [...document.querySelectorAll('.react-flow__node[data-id]')]
    .find((element) => element.getAttribute('data-id') === nodeId);
  const port = nodeElement?.querySelector(`.canvas-node__port-anchor[data-handlepos="${position}"]`);
  if (!port) return null;
  const rect = port.getBoundingClientRect();
  return {
    x: rect.left + rect.width / 2 - (containerRect?.left || 0),
    y: rect.top + rect.height / 2 - (containerRect?.top || 0),
  };
}

function getLeftPortCenter(nodeId, containerRect) {
  return getPortCenter(nodeId, 'left', containerRect);
}

function getPendingConnectionPath(start, end) {
  if (!start || !end) return '';
  const [path] = getBezierPath({
    sourceX: start.x,
    sourceY: start.y,
    sourcePosition: 'right',
    targetX: end.x,
    targetY: end.y,
    targetPosition: 'left',
  });
  return path;
}

function UnsupportedAction({ onClose }) {
  return <div className="absolute bottom-[92px] left-1/2 z-20 flex w-[280px] -translate-x-1/2 items-center justify-between rounded-[12px] border border-white-10 bg-surface-modal px-[14px] py-[10px] text-[13px] text-text-secondary shadow-[0_8px_28px_rgba(0,0,0,0.35)]"><span>该入口将在后续阶段开放</span><button type="button" className="border-0 bg-transparent p-0 text-text-hint" onClick={onClose} aria-label="关闭提示"><X size={16} /></button></div>;
}

import CanvasEditGate from './CanvasEditGate';

export default function CanvasPage(props) {
  if (props.example || !props.canvasId) return <CanvasEditor {...props} />;
  return <CanvasEditGate key={props.canvasId} canvasId={props.canvasId} back={props.onBackHome}>
    <CanvasEditor {...props} />
  </CanvasEditGate>;
}

function CanvasEditor({ example, edit, canvasId, onBackHome, onBackProjects, onSelectCanvas, storageUsage, storageError, onRefreshStorage, onGoToAssets }) {
  useEffect(() => {
    if (!canvasId || example) return;
    // 与节点共用缓存和在途请求；预取失败时由节点按原流程重新读取。
    void apiListModels({ category: 'video', availableOnly: true }).catch(() => {});
  }, [canvasId]);
  const [canvas, setCanvas] = useState(null);
  const [project, setProject] = useState(null);
  const [pendingNames, setPendingNames] = useState(null);
  const [opening, setOpening] = useState(null);
  const [currentUser, setCurrentUser] = useState({});
  const [profileOpen, setProfileOpen] = useState(false);
  const [loadedCanvasId, setLoadedCanvasId] = useState(null);
  const [error, setError] = useState('');
  const [activeTool, setActiveTool] = useState('select');
  const [showMiniMap, setShowMiniMap] = useState(false);
  const [notice, setNotice] = useState(false);
  const showCertification = useCallback(() => showGlobalToast(certificationMessage, 'error'), []);
  const [assetPickerOpen, setAssetPickerOpen] = useState(false);
  const [assetTarget, setAssetTarget] = useState(null);
  const [nodeMenu, setNodeMenu] = useState(null);
  const [flowInstance, setFlowInstance] = useState(null);
  const [viewportZoom, setViewportZoom] = useState(1);
  const [fittedExample, setFittedExample] = useState(null);
  const [viewport, setViewport] = useState({ x: 0, y: 0, zoom: 1 });
  const canvasContainerRef = useRef(null);
  const [canvasRevision, setCanvasRevision] = useState(null);
  const syncRef = useRef(null); const saveSessionRef = useRef(null);
  const acknowledgeSaveRef = useRef(null);
  const textBridgeRef = useRef(null);
  const textCancelRef = useRef(null);
  const [connectingNodeId, setConnectingNodeId] = useState(null);
  const [connectingHandleType, setConnectingHandleType] = useState('');
  const [connectionTargetId, setConnectionTargetId] = useState(null);
  const [connectionTargetStatus, setConnectionTargetStatus] = useState('');
  const [pendingConnection, setPendingConnection] = useState(null);
  const [upstreamConnection, setUpstreamConnection] = useState(null);
  const [mediaPreview, setMediaPreview] = useState(null);
  useEffect(() => {
    if (mediaPreview) window.dispatchEvent(new CustomEvent('canvas-media-preview-open'));
  }, [mediaPreview]);
  const [actionDialog, setActionDialog] = useState(null);
  const { enabled: snapEnabled, toggle: toggleSnap, guides: snapGuides, apply: applySnap, clear: clearSnap } = useCanvasSnapping(canvasId, canvasContainerRef);
  const importAssetsRef = useRef(null);
  const uploadFilesRef = useRef(null);
  const menuUploadInputRef = useRef(null);
  const menuUploadTargetRef = useRef(null);
  const pendingNodeClicksRef = useRef(new Map());
  const cancelPendingClicks = useCallback(() => {
    pendingNodeClicksRef.current.forEach((timer) => window.clearTimeout(timer));
    pendingNodeClicksRef.current.clear();
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  const [generationHistoryOpen, setGenerationHistoryOpen] = useState(false);
  const [nodeNavigatorOpen, setNodeNavigatorOpen] = useState(false);
  const restorePreviewRef = useRef(new Map());
  const [clipSession, setClipSession] = useState(null);
  const [exportJobs,setExportJobs] = useState([]);
  const [videoTasks, setVideoTasks] = useState([]);
  const history = useCanvasHistory(cancelPendingClicks, !clipSession &&
    !assetPickerOpen && !profileOpen && !actionDialog && !searchOpen);
  const { nodes, setNodes } = history;
  const [probes] = useState(() => createDurationProbes(type => document.createElement(type), mediaSeconds));
  useEffect(() => () => probes.dispose(), [probes]);
  useEffect(() => { probes.sync(nodes, setNodes); }, [nodes, probes, setNodes]);
  useCanvasCover(project, example ? null : canvas, example ? null : canvasId, nodes, canvasRevision);
  const operationLocks = useMemo(() => getCanvasOperationLocks(nodes), [nodes]);
  const selectionLocks = useRef(new Set());
  const onSelectResult = useCallback(async (nodeId, resultId) => {
    const owner = saveSessionRef.current;
    const auth = getAuthSessionGeneration();
    const key = JSON.stringify([auth,canvasId,nodeId]);
    if (!owner || owner.canvasId !== canvasId || selectionLocks.current.has(key)) return;
    const before = history.getCurrentNodes();
    let node = before.find(item => item.id === nodeId);
    if (!node || node.data.nodeResults?.currentResultId === resultId) return;
    const active = () => owner === saveSessionRef.current && auth === getAuthSessionGeneration();
    const valid = () => {
      if (!active()) return false;
      const items = history.getCurrentNodes();
      const target = items.find(item => item.id === nodeId);
      return target?.data.nodeResults === node.data.nodeResults && !target?.data.generating
        && !getCanvasOperationLocks(items).upstreamProtected.has(nodeId);
    };
    selectionLocks.current.add(key);
    try {
      if (!valid()) throw new Error('当前节点结果受到任务保护，请稍后再试');
      if (pendingMediaResults(node).length) {
        const previous = node.data.nodeResults.batches.flatMap(batch => batch.results);
        const target = previous.find(r => r.id === resultId);
        if (!target || !await textBridgeRef.current?.persist()) throw new Error('请等待素材保存后再切换');
        if (!active()) return;
        node = history.getCurrentNodes().find(item => item.id === nodeId);
        if (!node || !valid()) return;
        const results = node.data.nodeResults.batches.flatMap(batch => batch.results);
        if (!results.some(r => r.id === resultId)) {
          const matches = results.filter(r => r.assetId === target.assetId);
          if (matches.length !== 1) throw new Error('历史版本已更新，请重新选择');
          resultId = matches[0].id;
        }
      }
      selectCanvasNodeOutput(node,resultId);
      const saved = await saveCanvasSelection(canvasId,node,resultId,valid);
      if (!saved || !valid()) return;
      setNodes(items => items.map(item => {
        if (item.id !== nodeId || item.data.nodeResults !== node.data.nodeResults) return item;
        const selected = selectCanvasNodeOutput(item,resultId);
        return { ...selected, data: { ...selected.data, outputVersion:saved.outputVersion } };
      }));
    } catch (error) { if (active()) showGlobalToast(error.message,'warning'); }
    finally { selectionLocks.current.delete(key); }
  }, [canvasId, history, setNodes]);
  const commitUserText = useCallback((nodeId, content) => {
    const current = history.getCurrentNodes();
    const node = current.find((item) => item.id === nodeId && item.type === 'text');
    if (!node || typeof content !== 'string' || node.data.generating || node.data.generationPending || node.data.editing
      || node.data.submissionLocked) return false;
    const now = Date.now(), id = `canvas-text-edit-${crypto.randomUUID()}`;
    setNodes((items) => items.map((item) => item.id === nodeId ? commitCanvasNodeOutput(item, {
      id, source: 'edit', requestedCount: 1, results: [{ id: `${id}-result`, index: 0, type: 'text', content }],
      submittedAt: now, completedAt: now, snapshot: { source: 'inline-edit' }, taskIds: [],
    }) : item));
    return true;
  }, [history, setNodes]);
  const refreshMediaSource = useCallback((asset, type = 'video') => {
    const { asset_id = asset.assetId, liveMaterialAssetId } = asset;
    if (example || (!asset_id && !liveMaterialAssetId)) return undefined;
    const auth = getAuthSessionGeneration();
    const owner = saveSessionRef.current;
    const key = JSON.stringify([auth, canvasId, type, asset_id, liveMaterialAssetId]);
    return resolveVideoOnce(key, async () => {
      const [resolved] = await resolveCanvasDocumentAssets(canvasId,
        [{ type, data: { asset: { asset_id, liveMaterialAssetId, asset_type: type } } }],
        apiResolveCanvasAssetViews, { normalizeMediaUrl: normalizeImageUrl, signal: AbortSignal.timeout(15000) });
      const value = resolved.data.asset;
      if (owner !== saveSessionRef.current || auth !== getAuthSessionGeneration()) return undefined;
      return value?.asset_type === type && value.url ? value : undefined;
    });
  }, [canvasId, example]);
  const refreshVideoSource = refreshMediaSource;
  const resolvePreviewAssets = useCallback(async (targetNodes, ids) => {
    const unique = [...new Set(ids)];
    if (!unique.length) return;
    const token = {};
    const owner = saveSessionRef.current;
    const session = getAuthSessionGeneration();
    unique.forEach((nodeId) => restorePreviewRef.current.set(nodeId, token));
    try {
      const resolved = await resolveCanvasDocumentAssets(canvasId, targetNodes.filter((node) => unique.includes(node.id)),
        apiResolveCanvasAssetViews, { normalizeMediaUrl: normalizeImageUrl });
      if (saveSessionRef.current !== owner || session !== getAuthSessionGeneration()) return;
      setNodes((current) => {
        const resolvedById = new Map(resolved.map((node) => [node.id, node]));
        return current.map((node) => {
          if (restorePreviewRef.current.get(node.id) !== token) return node;
          const enriched = resolvedById.get(node.id);
          if (!enriched) return node;
          return mergeCanvasResolvedAssetViews(node, enriched);
        });
      }, { record: false, origin: 'system' });
    } catch (error) { if (saveSessionRef.current === owner) showGlobalToast(error.message || '历史素材预览恢复失败', 'warning'); }
  }, [canvasId, setNodes]);
  useEffect(() => {
    if (loadedCanvasId !== canvasId) return undefined;
    const refreshLiveMaterials = () => {
      const current = history.getCurrentNodes();
      const live = current.filter((node) => node.data.asset?.liveMaterialAssetId);
      if (!live.length) return;
      void resolveCanvasDocumentAssets(canvasId, live, apiResolveCanvasAssetViews, { normalizeMediaUrl: normalizeImageUrl })
        .then((resolved) => {
          const byId = new Map(resolved.map((node) => [node.id, node]));
          setNodes((nodesNow) => nodesNow.map((node) => byId.has(node.id)
            ? mergeCanvasResolvedAssetViews(node, byId.get(node.id)) : node), { record: false, origin: 'system' });
        })
        .catch((refreshError) => showGlobalToast(refreshError.message || '真人素材状态刷新失败，请稍后重试', 'warning'));
    };
    window.addEventListener(PROVIDER_CREDENTIAL_CHANGED_EVENT, refreshLiveMaterials);
    return () => window.removeEventListener(PROVIDER_CREDENTIAL_CHANGED_EVENT, refreshLiveMaterials);
  }, [canvasId, history, loadedCanvasId, setNodes]);
  useEffect(() => {
    if (loadedCanvasId !== canvasId) return;
    const present = new Set(nodes.map((node) => node.id));
    for (const id of restorePreviewRef.current.keys()) if (!present.has(id)) restorePreviewRef.current.delete(id);
    // 目标画布持有素材之前解析会返回不可用，导致保存时丢失素材编号。
    const missing = nodes.filter((node) => !node.data.pendingMediaCopy && !restorePreviewRef.current.has(node.id)
      && ((['video', 'audio'].includes(node.type) && node.data.asset?.asset_id && !node.data.asset.url && !node.data.asset.availability)
        || node.data.nodeResults?.batches.some((batch) => batch.results.some((result) => result.assetId
          && !node.data.resultAssetViews?.[result.assetId]))));
    if (missing.length) void resolvePreviewAssets(missing, missing.map((node) => node.id));
  }, [nodes, canvasId, loadedCanvasId, resolvePreviewAssets]);
  const [resultMediaRevisions, setResultMediaRevisions] = useState({});
  const recordResultMediaRevision = useCallback((nodeId, assetId) => {
    setResultMediaRevisions((current) => ({
      ...current,
      [nodeId]: { ...(current[nodeId] || {}), [assetId]: (current[nodeId]?.[assetId] || 0) + 1 },
    }));
  }, []);
  const retryResultMedia = useMemo(() => createCanvasResultMediaRetry({
    canvasId,
    getOwner: () => saveSessionRef.current,
    getAuthSessionGeneration,
    getNodes: history.getCurrentNodes,
    setNodes,
    resolveNodes: (targetNodes) => resolveCanvasDocumentAssets(
      canvasId, targetNodes, apiResolveCanvasAssetViews, { normalizeMediaUrl: normalizeImageUrl },
    ),
    recordRevision: recordResultMediaRevision,
  }), [canvasId, history.getCurrentNodes, recordResultMediaRevision, setNodes]);
  const textEditor = useCanvasTextEditor({ nodes, history, cancelPendingClicks });
  const imageEdits = useCanvasImageEdits({ nodes, setNodes, canvasId, cancelPendingClicks, bridgeRef: textBridgeRef });
  const videoEdits = useCanvasVideoEdits({ nodes, setNodes, canvasId, cancelPendingClicks, bridgeRef: textBridgeRef });
  const projectName = project?.name || canvas?.project_name || canvas?.projectName || '自由画布项目';
  const canvasFiles = useCanvasFileActions({ nodes, setNodes, bridgeRef: textBridgeRef, name: projectName, flowInstance, canvasId });
  const search = useCanvasSearch({ nodes, setNodes, flowInstance, containerRef: canvasContainerRef, cancelPendingClicks, open: searchOpen, setOpen: setSearchOpen });
  const grouping = useCanvasGrouping(nodes, setNodes, cancelPendingClicks, false);
  const nodeActions = useCanvasNodeActions({ nodes, setNodes, undo: history.undo, redo: history.redo, getUndoToken: history.getUndoToken, cancelPendingClicks, flowInstance,
    projectId: canvas?.project_id, canvasId,
    containerRef: canvasContainerRef, beforeDelete: (ids) => textCancelRef.current?.(ids),
    enabled: !clipSession && loadedCanvasId === canvasId && !error && !assetPickerOpen && !profileOpen && !searchOpen,
    dialog: actionDialog, setDialog: setActionDialog });
  // 多图生成完成后的历史入口提示属运行态：只保留到用户查看或刷新页面，不写入画布文档与撤销历史。
  const [resultHintCounts, setResultHintCounts] = useState({});
  const acknowledgeResultHint = useCallback((nodeId) => {
    setResultHintCounts((current) => Object.hasOwn(current, nodeId)
      ? Object.fromEntries(Object.entries(current).filter(([id]) => id !== nodeId)) : current);
  }, []);
  const retainMultiResultHint = useCallback((nodeId, count) => {
    setResultHintCounts((current) => ({ ...current, [nodeId]: count }));
  }, []);
  const textTasks = useCanvasTextGeneration(nodes, setNodes, canvasId, cancelPendingClicks, textBridgeRef);
  const generateText = textTasks.generate;
  useEffect(() => { textCancelRef.current = textTasks.cancel; }, [textTasks.cancel]);
  const generateImage = useCanvasImageGeneration(nodes, setNodes, cancelPendingClicks, canvas?.project_id, textBridgeRef, canvasId, retainMultiResultHint);
  const generateVideo = useCanvasVideoGeneration(nodes, setNodes, cancelPendingClicks, textBridgeRef, canvasId, showCertification);
  const generateAudio = useCanvasAudioGeneration(nodes, setNodes, cancelPendingClicks, textBridgeRef, canvasId);
  const enterNodeRef = useRef(grouping.enterNode);
  useEffect(() => { enterNodeRef.current = grouping.enterNode; }, [grouping.enterNode]);
  const openReferencePicker = useCallback((target) => {
    setAssetTarget(target);
    setAssetPickerOpen(true);
  }, []);
  const referenceGraph = useCanvasReferences(grouping.nodes, setNodes, openReferencePicker, uploadFilesRef);
  const { upstreamUpdatedIds, upstreamUpdateKeys } = getCanvasUpstreamUpdates(nodes, referenceGraph.edges);
  const stack = useMemo(() => getCanvasStackPresentation(referenceGraph.nodes, referenceGraph.edges), [referenceGraph.nodes, referenceGraph.edges]);
  const jobs = useMemo(() => exportJobs.filter(j => j.canvasId === canvasId), [exportJobs, canvasId]);
  const { exportsByTarget, tasksByNode } = indexCanvasJobs(jobs, videoTasks, canvasId);
  const clipIds = new Set(stack.nodes.filter(n => n.type === 'clip').map(n => n.id));
  const presentation = {nodes:useMemo(() => presentClipJobs(stack.nodes, jobs), [stack.nodes, jobs]),edges:stack.edges.slice()};
  for (const video of presentation.nodes) {
    if (!['video','clipOutput'].includes(video.type)) continue;
    const job = video.data.exportJob || exportsByTarget.get(video.id);
    const source = video.data.clipSourceId || (!job?.detached && job?.nodeId);
    if (!source || !clipIds.has(source)) continue;
    presentation.edges.push({id:`clip-source:${video.id}`,type:'clipSource',source,sourceHandle:'clip-output',target:video.id,selectable:false,deletable:false,data:{disconnect:example ? null : () => {
      if (job) {
        saveSessionRef.current.detached?.add(job.targetNodeId);
        try { localStorage.setItem(`clip-detached:${canvasId}:${job.targetNodeId}`, '1'); }
        catch { showGlobalToast('warning','断开记录无法保存，刷新后可能再次显示来源线'); }
        setExportJobs(list=>list.map(j=>j.executionId===job.executionId ? {...j,detached:true} : j));
      }
      setNodes(items=>items.map(n=>{
        if (n.id !== (job?.targetNodeId || video.id) || !n.data.clipSourceId) return n;
        const data = {...n.data}; delete data.clipSourceId;
        return {...n,data};
      }));
    }}});
  }

  const clearPendingConnection = useCallback(() => {
    setPendingConnection(null);
    setConnectingNodeId(null);
    setConnectingHandleType('');
    setConnectionTargetId(null);
    setConnectionTargetStatus('');
    setNodeMenu(null);
    setUpstreamConnection(null);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const session = getAuthSessionGeneration();
    const isCurrent = () => !cancelled && session === getAuthSessionGeneration();
    const controller = new AbortController();
    if (example) {
      try {
        const page = example.data.canvases.find(c => c.id === canvasId);
        const restored = readCanvasDocument(page);
        const media = new Map((example.media || []).map(m => [m.id, m]));
        const states = new Map((page.nodeStates || []).map(s => [s.nodeId, s]));
        const visible = restored.nodes.map(node => restoreExampleNode(node, states.get(node.id), media));
        setCanvas({ ...page, project_name: example.title });
        setNodes(fitCanvasGroups(visible), { record: false, origin: 'load' });
        setFittedExample(null);
      } catch (failure) { setError(failure.message || '示例加载失败'); }
      setLoadedCanvasId(canvasId);
      return;
    }
    saveSessionRef.current = { canvasId, session: createCanvasSaveSession(apiUpdateCanvasDocument, undefined, { read: apiGetCanvasDocument, current: isCurrent, project: doc => canvasDocumentForSave(doc), local: () => syncRef.current.local(), reconcile: (...args) => syncRef.current.reconcile(...args) }), textEdits: new Map() };
    const started = performance.now();
    const mark = stage => {
      if (import.meta.env.DEV && isCurrent()) console.debug('画布加载', stage, Math.round(performance.now() - started), '毫秒');
    };
    apiGetCurrentUser().then(user => {
      if (isCurrent()) setCurrentUser(user || {});
    }).catch(() => {});
    const failLoad = message => {
      saveSessionRef.current = null;
      controller.abort();
      setError(message);
    };
    const documentRead = loadCanvasStage(controller, 30000, '画布读取', signal => apiGetCanvasDocument(canvasId, { signal }));
    Promise.allSettled([documentRead]).then(async ([documentResult]) => {
      if (!isCurrent()) return;
      mark('文档返回');
      if (documentResult.status === 'rejected') {
        failLoad(documentResult.reason?.message || '画布加载失败，请返回重试');
      } else {
        try {
          const document = readCanvasDocument(documentResult.value);
          const projectId = documentResult.value?.project_id;
          const title = documentResult.value.title;
          setPendingNames({ canvasId, title });
          // 预览与编辑历史隔离。批量导入需要素材尺寸才能计算布局。
          const preview = document.nodes.length > 0 && new URL(window.location.href).searchParams.get('centerImport') !== '1';
          if (preview) {
            setViewport(document.viewport);
            setViewportZoom(document.viewport.zoom || 1);
            const pendingResults = new Set((documentResult.value.nodeStates || [])
              .filter(state => state.currentResultId).map(state => state.nodeId));
            setOpening({ canvasId, ...prepareOpeningPreview(document.nodes, pendingResults) });
          }
          const readProject = async () => {
            const details = projectId ? await apiReadCanvasProject(projectId, { signal: controller.signal }) : null;
            if (isCurrent() && !controller.signal.aborted) setPendingNames({ canvasId, title, projectName: details?.name || documentResult.value.project_name || documentResult.value.projectName });
            mark('项目信息');
            return details;
          };
          const readMedia = async () => {
            const recovered = await restoreCanvasOutputs(canvasId, document.nodes, documentResult.value.nodeStates, controller.signal, isCurrent);
            if (!isCurrent() || controller.signal.aborted) return;
            mark('生成结果');
            const resolved = await resolveCanvasDocumentAssets(
              canvasId, recovered, apiResolveCanvasAssetViews, { signal: controller.signal, normalizeMediaUrl: normalizeImageUrl },
            );
            mark('素材地址');
            return resolved;
          };
          const [projectDetails, resolved] = await loadCanvasStage(controller, 120000, '画布资源恢复',
            () => Promise.all([readProject(), readMedia()]));
          if (!isCurrent()) return;
          let restoredNodes = resolved;
          setError('');
          if (restoredNodes.some(node => node.data.assetUnavailable)) showGlobalToast('warning', '部分虚拟认证素材暂不可用，已保留节点，请刷新重试或重新从资产库导入');
          setProject(projectDetails);
          setCanvas(documentResult.value);
          restorePreviewRef.current.clear();
          let initialView = document.viewport;
          const location = new URL(window.location.href);
          const frame = canvasContainerRef.current?.getBoundingClientRect();
          if (location.searchParams.get('centerImport') === '1' && frame?.width && frame.height && restoredNodes.length) {
            // 按导入时的行列排布，使用卡片实际宽高留出间距，再计算整组视口。
            const gap = 40;
            const rows = new Map();
            for (const node of restoredNodes) {
              if (!rows.has(node.position.y)) rows.set(node.position.y, []);
              rows.get(node.position.y).push(node);
            }
            const positions = new Map();
            let y = 0;
            for (const [, row] of [...rows].sort(([a], [b]) => a - b)) {
              let x = 0;
              let height = 0;
              for (const node of row.sort((a, b) => a.position.x - b.position.x)) {
                const size = getCanvasAssetNodeSize(node.data.asset || { asset_type: node.type });
                positions.set(node.id, { x, y });
                x += size.width + gap;
                height = Math.max(height, size.height);
              }
              y += height + gap;
            }
            restoredNodes = restoredNodes.map(node => ({ ...node, position: positions.get(node.id) }));
            const bounds = getCanvasImportBounds(restoredNodes.map(node => ({
              ...node.position, ...getCanvasAssetNodeSize(node.data.asset || { asset_type: node.type }),
            })));
            const zoom = Math.max(0.2, Math.min(1, (frame.width - 96) / bounds.width, (frame.height - 160) / bounds.height));
            initialView = {
              x: frame.width / 2 - (bounds.x + bounds.width / 2) * zoom,
              y: frame.height / 2 - (bounds.y + bounds.height / 2) * zoom,
              zoom,
            };
            // 仅消费本次导入的定位请求，后续刷新恢复用户保存的视角。
            location.searchParams.delete('centerImport');
            window.history.replaceState(window.history.state, '', location.href);
          }
          setNodes(fitCanvasGroups(restoredNodes), { record: false, origin: 'load' });
          if (!preview) {
            setViewport(initialView);
            setViewportZoom(initialView.zoom || 1);
          }
          saveSessionRef.current.session.remember?.(canvasId, documentResult.value.document, documentResult.value.revision);
          setCanvasRevision(documentResult.value?.revision ?? null);
          const states = documentResult.value.nodeStates || [];
          const recoveryBase = new Map(restoredNodes.map(node => [node.id,node]));
          const signal = controller.signal;
          const owner = saveSessionRef.current;
          setExportJobs(list=>list.filter(j=>j.canvasId===canvasId && j.phase==='failed'));
          owner.detached = new Set();
          const positions = new Map();
          const moved = owner.clipPositions = createClipPositions(canvasId);
          owner.exports = createClipExports({canvasId,signal,current:isCurrent,submit:apiSubmitCanvasExecution,
            recover:apiRecoverCanvasRun,update:job=>{
              const dismissal = `clip-dismissed:${canvasId}:${job.executionId}`;
              try { if (job.phase==='failed' && localStorage.getItem(dismissal)) return; } catch { /* 浏览器禁用本地存储 */ }
              const items = history.getCurrentNodes();
              const source = items.find(n=>n.id===job.nodeId);
              const target = items.find(n=>n.id===job.targetNodeId);
              try {
                if (localStorage.getItem(`clip-detached:${canvasId}:${job.targetNodeId}`)) owner.detached.add(job.targetNodeId);
              } catch { /* 浏览器禁用本地存储 */ }
              if (job.phase === 'done') {
                const restored = moved.read(job.targetNodeId);
                if (restored && target?.type === 'video' && !target.parentId && !positions.has(target.id)) {
                  setNodes(list=>list.map(n=>n.id===target.id ? {...n,position:restored} : n),{record:false,origin:'system'});
                }
                if (target?.type === 'video' && source?.type === 'clip') {
                  setExportJobs(list=>mergeClipJob(list,{...job,position:target.position,detached:owner.detached.has(job.targetNodeId)}));
                } else setExportJobs(list=>list.filter(j=>j.executionId!==job.executionId));
                return;
              }
              if (!positions.has(job.targetNodeId)) {
                const position = {x:(source?.position.x || 0)+(source?.measured?.width || 360)+100,y:source?.position.y || 0};
                const taken = [...items.map(n=>n.position),...positions.values()];
                while (taken.some(p=>Math.abs(p.x-position.x)<350 && Math.abs(p.y-position.y)<260)) position.y+=300;
                positions.set(job.targetNodeId,target?.position || moved.read(job.targetNodeId) || position);
              }
              const entry = {...job,position:positions.get(job.targetNodeId),detached:owner.detached.has(job.targetNodeId)};
              if (job.phase==='failed' && !example) entry.dismiss = () => {
                moved.clear(job.targetNodeId);
                try { localStorage.setItem(dismissal,'1'); } catch { showGlobalToast('warning','删除记录无法保存，刷新后可能再次显示'); }
                setExportJobs(list=>list.filter(j=>j.executionId!==job.executionId));
              };
              setExportJobs(list=>mergeClipJob(list,entry));
            },
            get:apiGetCanvasRun,toast:showGlobalToast,sync:async target => {
              const existing = history.getCurrentNodes().some(n=>n.id===target && n.data.asset?.asset_id);
              const revision = await owner.session.refresh(canvasId,()=>syncRef.current.local());
              if (!isCurrent() || owner !== saveSessionRef.current || !Number.isInteger(revision)) return false;
              owner.savedRevision = revision;
              setCanvasRevision(revision);
              const ready = history.getCurrentNodes().some(n => n.id === target && n.type === 'video' && n.data.asset?.asset_id);
              if (ready) setNodes(items=>items.map(n=>{
                if (n.id!==target) return n;
                const data = {...n.data};
                if (owner.detached.has(target)) delete data.clipSourceId;
                return {...n,data,position:existing || n.parentId ? n.position : moved.read(target) || positions.get(target) || n.position};
              }),{record:false,origin:'system'});
              return ready && history.getCurrentNodes().some(n=>n.id===target && n.data.asset?.asset_id);
            }});
          const report = failure => { if (isCurrent() && !signal.aborted) console.warn('画布任务查询未完成', failure?.code || failure?.name); };
          const wait = (stop,ms) => new Promise(resolve => {
            const timer = setTimeout(done,ms);
            function done() { clearTimeout(timer); stop.removeEventListener('abort',done); resolve(); }
            stop.addEventListener('abort',done,{once:true});
          });
          let otherPending = [], videoPending = [];
          const syncPending = () => setNodes(items => syncRecoveredMedia(items, [...otherPending, ...videoPending]), {record:false, origin:'system'});
          setVideoTasks([]);
          owner.trackVideoEdit = createVideoTasks({canvasId, signal, current:isCurrent, wait,
            get:apiGetCanvasRun, recover:apiRecoverCanvasRun, toast:showGlobalToast,
            update: tasks => {
              setVideoTasks(tasks);
              videoPending = tasks.filter(task => task.phase === 'busy').map(task => ({...task,targetNodeId:task.nodeId}));
              syncPending();
            },
            sync: async target => {
              const revision = await owner.session.refresh(canvasId,()=>syncRef.current.local());
              if (!isCurrent() || owner !== saveSessionRef.current || !Number.isInteger(revision)) return false;
              owner.savedRevision = revision;
              setCanvasRevision(revision);
              return history.getCurrentNodes().some(n=>n.id===target && n.type==='video' && n.data.asset?.asset_id);
            }});
          if (states.length || restoredNodes.some(n=>n.type==='clip' || n.type==='video')) void followCanvasExecutions({
            onVideoEdit: job => { if (recoveryBase.has(job.nodeId)) void owner.trackVideoEdit(job,true); },
            onVideoFailure: result => { if (needsCanvasVideoCertification(result)) showCertification(); }, canvasId, states, signal, current:isCurrent,
            list:apiGetCanvasRuns, get:apiGetCanvasRun, report, onClip:owner.exports.resume,
            onPending: jobs => { otherPending = jobs; syncPending(); }, wait,
            apply: async (versions, onlyId) => {
              const fresh = await apiGetCanvasDocument(canvasId);
              if (!isCurrent()) return;
              const changed = fresh.nodeStates.filter(state => (!onlyId || state.nodeId === onlyId)
                && versions.has(state.nodeId) && state.currentResultId && state.outputVersion > versions.get(state.nodeId));
              if (!changed.length) return;
              const original = changed.map(state => recoveryBase.get(state.nodeId)).filter(Boolean);
              const outputs = await restoreCanvasOutputs(canvasId,original,changed,signal,isCurrent);
              if (!isCurrent()) return;
              const ready = await resolveCanvasDocumentAssets(canvasId,outputs,apiResolveCanvasAssetViews,{signal,normalizeMediaUrl:normalizeImageUrl});
              if (!isCurrent()) return;
              setNodes(items => items.map(node => {
                const next = ready.find(item => item.id === node.id);
                const initial = original.find(item => item.id === node.id);
                if (!next || !initial || node.type !== next.type || (node.data.generating && !isRecoveredMedia(node)) || node.data.generationPending
                  || node.data.content !== initial.data.content || node.data.nodeResults !== initial.data.nodeResults
                  || node.data.asset?.asset_id !== initial.data.asset?.asset_id) return node;
                return {...node,data:{...node.data,content:next.data.content,asset:next.data.asset,
                  resultAssetViews:next.data.resultAssetViews,nodeResults:next.data.nodeResults,outputVersion:next.data.outputVersion}};
              }),{record:false,origin:'system'});
              for (const state of changed) {
                const next = ready.find(item => item.id === state.nodeId);
                if (next) recoveryBase.set(state.nodeId,next);
                versions.set(state.nodeId,state.outputVersion);
              }
            },
          }).catch(report);
        } catch (loadError) {
          if (!isCurrent()) return;
          failLoad(loadError?.message || '画布素材恢复失败，请返回重试');
        }
      }
      if (!isCurrent()) return;
      setOpening(null);
      setLoadedCanvasId(canvasId);
    });
    return () => { cancelled = true; controller.abort(); saveSessionRef.current = null; };
  }, [canvasId, setNodes, example]);

  const renameProject = async (name) => {
    if (!project?.id) throw new Error('项目尚未加载完成，请稍后重试');
    const session = getAuthSessionGeneration();
    const updated = await apiRenameCanvasProject(project.id, { name });
    if (session === getAuthSessionGeneration()) setProject(updated);
  };

  useEffect(() => () => {
    pendingNodeClicksRef.current.forEach((timer) => window.clearTimeout(timer));
    pendingNodeClicksRef.current.clear();
  }, []);

  const notifyUnsupported = useCallback(() => { setNotice(true); window.setTimeout(() => setNotice(false), 2400); }, []);
  const loading = loadedCanvasId !== canvasId;
  const requestedClipId = !example && !error ? new URLSearchParams(window.location.search).get('clip') : null;
  const restoringClip = requestedClipId && (loading || clipSession?.id !== requestedClipId);
  const changeClip = useCallback((id) => {
    const url = new URL(window.location.href);
    if (id) url.searchParams.set('clip', id);
    else url.searchParams.delete('clip');
    window.history.replaceState(window.history.state, '', url);
    setClipSession(id ? { id } : null);
  }, []);
  useEffect(() => {
    if (loading || error || example) return;
    const id = requestedClipId;
    if (id && !nodes.some(n => n.id === id && n.type === 'clip' && n.data.clip)) {
      changeClip(null);
    } else if (id !== (clipSession?.id ?? null)) {
      setClipSession(id ? { id } : null);
    }
  }, [canvasId, loading, error, example, nodes, clipSession, changeClip, requestedClipId]);
  const names = pendingNames?.canvasId === canvasId ? pendingNames : null;
  const headerProject = loading ? example?.title || names?.projectName : error ? '—' : projectName;
  const headerTitle = loading ? example?.data.canvases.find(item => item.id === canvasId)?.title || names?.title : error ? '—' : canvas?.title || '未命名画布';
  const previewNodes = loading && opening?.canvasId === canvasId ? opening.nodes : null;
  const fittingExample = Boolean(example && !loading && !error && fittedExample !== canvasId && nodes.some(node => !node.hidden));
  useEffect(() => {
    if (!loading && !fittingExample) finishExampleNotice();
  }, [loading, fittingExample]);
  useStartupLoading(loading && !previewNodes && !error);
  useEffect(() => {
    if (clipSession) return;
    const onKeyDown = (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'f'
        && !event.altKey && !event.shiftKey
        && !event.target.closest?.('input, textarea, select, [contenteditable="true"]')) {
        event.preventDefault();
        search.show();
        return;
      }
      const tool = getCanvasToolShortcut(event,
        !loading && !error && !assetPickerOpen && !profileOpen && !actionDialog && !searchOpen && !nodeNavigatorOpen);
      if (!tool) return;
      event.preventDefault();
      setActiveTool(tool);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clipSession, loading, error, assetPickerOpen, profileOpen, actionDialog, searchOpen, nodeNavigatorOpen, search]);
  const handleLogout = async () => {
    try {
      await apiLogout();
      clearTokens();
      onBackHome();
    } catch (failure) {
      showGlobalToast(failure.message || '退出失败，请重试', 'error');
    }
  };

  const handleUnsupported = notifyUnsupported;
  const applyCanvasChanges = useCallback((changes) => {
    const currentNodes = history.getCurrentNodes();
    // 观察器会重复报告已应用的尺寸。保留拖动开始、结束和实际宽高变化。
    const safeChanges = guardCanvasNodeChanges(currentNodes, changes).filter(change => {
      if (change.type !== 'dimensions' || !change.dimensions) return true;
      const node = currentNodes.find(item => item.id === change.id);
      if (node?.type !== 'text') return true;
      const { width, height } = change.dimensions;
      if (change.resizing !== undefined && change.resizing !== node.resizing) return true;
      if (change.setAttributes && (width !== node.width || height !== node.height)) return true;
      return width !== node.measured?.width || height !== node.measured?.height;
    });
    if (!safeChanges.length) return;
    const resizeChanges = safeChanges.filter((change) => change.type === 'dimensions' && typeof change.resizing === 'boolean');
    if (resizeChanges.some((change) => change.resizing && !currentNodes.find((node) => node.id === change.id)?.resizing)) { cancelPendingClicks(); history.begin(); }
    if (safeChanges.some((change) => change.type === 'select' || change.type === 'remove')) cancelPendingClicks();
    setNodes((current) => {
      const persistedChanges = safeChanges.filter((change) => !(change.type === 'dimensions' && current.find((node) => node.id === change.id)?.data.stacked));
      let next = applyNodeChanges(persistedChanges.map((change) => restoreCanvasStackPositionChange(change, current)), current);
      const moving = safeChanges.filter((change) => change.type === 'position' && change.position && typeof change.dragging === 'boolean');
      if (moving.length && !changes.some(change => change.type === 'position' && change.id.startsWith('clip-preview:'))) {
        next = applySnap(next, moving.map((change) => change.id), viewportZoom);
        if (moving.every((change) => !change.dragging)) clearSnap();
      }
      if (next.filter((node) => node.selected).length !== 1) next = setCanvasSelection(next, next.filter((node) => node.selected).map((node) => node.id));
      return fitCanvasGroups(next);
    }, { record: safeChanges.some((change) => !['select', 'dimensions'].includes(change.type) || (change.type === 'dimensions' && (change.setAttributes || typeof change.resizing === 'boolean'))) });
    if (resizeChanges.some((change) => change.resizing === false)) history.end();
  }, [cancelPendingClicks, setNodes, applySnap, clearSnap, viewportZoom, history]);
  // 将同一帧内连续的文本拖动合并；结束事件立即提交，保留一次撤销的边界。
  const resizeQueue = useRef({ frame: null, changes: null });
  useEffect(() => {
    const queue = resizeQueue.current;
    return () => {
      if (queue.frame !== null) cancelAnimationFrame(queue.frame);
      queue.frame = queue.changes = null;
    };
  }, [canvasId]);
  const handleNodesChange = useCallback(changes => {
    const previews = changes.filter(change => change.id?.startsWith('clip-preview:'));
    if (previews.length) {
      for (const change of previews) {
        if (change.type !== 'position') continue;
        const job = jobs.find(j => j.phase === 'busy' && `clip-preview:${j.executionId}` === change.id);
        if (job) saveSessionRef.current?.clipPositions?.move(job.targetNodeId,change.position,change.dragging);
      }
      setExportJobs(list => changeClipPreviews(list,previews));
      if (previews.length === changes.length) return;
    }
    const queue = resizeQueue.current;
    const drag = changes.find(change => change.type === 'dimensions' && change.resizing === true);
    if (drag && changes.every(change => change.id === drag.id && ['position', 'dimensions'].includes(change.type))
      && history.getCurrentNodes().some(node => node.id === drag.id && node.type === 'text')) {
      queue.changes = changes;
      if (queue.frame === null) queue.frame = requestAnimationFrame(() => {
        const latest = queue.changes;
        queue.frame = queue.changes = null;
        if (latest) applyCanvasChanges(latest);
      });
      return;
    }
    if (queue.frame !== null && changes.some(change => change.resizing === false || change.type === 'remove')) {
      cancelAnimationFrame(queue.frame);
      const last = queue.changes;
      queue.frame = queue.changes = null;
      if (last) applyCanvasChanges(last);
    }
    applyCanvasChanges(changes);
  }, [applyCanvasChanges, history, jobs]);
  const clearClipSelection = useCallback(() => {
    setExportJobs(list => list.some(j=>j.preview?.selected)
      ? list.map(j=>j.preview?.selected ? {...j,preview:{...j.preview,selected:false}} : j) : list);
  }, []);
  const cancelPendingNodeClick = useCallback((nodeId) => {
    const timer = pendingNodeClicksRef.current.get(nodeId);
    if (!timer) return;
    window.clearTimeout(timer);
    pendingNodeClicksRef.current.delete(nodeId);
  }, []);
  const handleNodeDragStart = useCallback(() => {
    clearSnap();
    cancelPendingClicks();
    history.begin();
  }, [cancelPendingClicks, history, clearSnap]);
  const handleNodeDragStop = useCallback(() => {
    clearSnap();
    history.end();
  }, [history, clearSnap]);
  const handleImageReferenceLimitChange = useCallback((nodeId, imageReferenceLimit) => {
    setNodes((current) => {
      const target = current.find((item) => item.id === nodeId);
      if (!target || target.data.imageReferenceLimit === imageReferenceLimit) return current;
      return current.map((item) => item.id === nodeId
        ? { ...item, data: { ...item.data, imageReferenceLimit } }
        : item);
    });
  }, [setNodes]);
  const handleVideoCapabilitiesChange = useCallback((nodeId, capabilities) => {
    setNodes((current) => {
      const target = current.find((item) => item.id === nodeId);
      if (!target || target.data.videoCapabilities === capabilities
        || JSON.stringify(target.data.videoCapabilities) === JSON.stringify(capabilities)) return current;
      return current.map((item) => item.id === nodeId
        ? { ...item, data: { ...item.data, videoCapabilities: capabilities } }
        : item);
    });
  }, [setNodes]);
  const handleGenerationModeChange = useCallback((nodeId, generationMode) => {
    setNodes((current) => current.map((item) => item.id === nodeId
      ? { ...item, data: { ...item.data, generationMode } }
      : item));
  }, [setNodes]);
  // 模型选择随节点持久化，但回调本身是临时字段，加载后必须按 nodeId 重新注入。
  const handleNodeModelChange = useCallback((nodeId, model) => {
    setNodes((current) => current.map((item) => item.id === nodeId
      ? { ...item, data: { ...item.data, model } }
      : item));
  }, [setNodes]);
  const handleNodeAssetChange = useCallback((nodeId, asset, options = {}) => {
    if (asset == null) return;
    const assets = Array.isArray(asset) ? asset : [asset];
    const target = options.purpose === 'replace'
      ? { nodeId, nodeType: options.nodeType, purpose: 'replace' }
      : { nodeId };
    const files = assets.map((item) => item.file).filter(Boolean);
    return files.length ? uploadFilesRef.current?.(files, target) : importAssetsRef.current?.(assets, target);
  }, []);
  const handleNodeSelectAsset = useCallback((nodeId, nodeType, options = {}) => {
    cancelPendingClicks();
    setAssetTarget({ nodeId, nodeType, ...(options.purpose === 'replace' ? { purpose: 'replace' } : {}) });
    setAssetPickerOpen(true);
  }, [cancelPendingClicks]);
  const addNode = useCallback((type, position, connection = null, asset = null, parentId) => {
    if (example) return edit();
    const node = createCanvasNode(type, position || { x: 160 + (nodes.length % 3) * 280, y: 160 + Math.floor(nodes.length / 3) * 300 });
    node.data.onPromptChange = (nodeId, prompt, promptSnapshot) => setNodes((current) => current.map((item) => item.id === nodeId ? { ...item, data: { ...item.data, prompt, promptSnapshot } } : item));
    node.data.onModelChange = handleNodeModelChange;
    node.data.onImageReferenceLimitChange = handleImageReferenceLimitChange;
    node.data.onVideoCapabilitiesChange = handleVideoCapabilitiesChange;
    node.data.onGenerationModeChange = handleGenerationModeChange;
    node.data.onContentChange = commitUserText;
    node.data.onCancelPendingClick = cancelPendingNodeClick;
    node.data.onEnterEditing = (nodeId) => {
      cancelPendingNodeClick(nodeId);
      enterNodeRef.current(nodeId);
    };
    node.data.onGenerate = (payload) => {
      if (type === 'text') return generateText(payload);
      if (type === 'image') return generateImage(payload);
      if (type === 'video') return generateVideo(payload);
      if (type === 'audio') return generateAudio(payload);
      return handleUnsupported();
    };
    if (!connection) setNodes((current) => {
      const next = appendCanvasNode(current, node, parentId);
      return asset ? applyCanvasAsset(next, node.id, asset) : next;
    });
    else {
      const resolvedConnection = connection.direction === 'upstream' ? {
          source: node.id,
          sourceHandle: `${node.type}-output`,
          target: connection.currentNodeId,
          targetHandle: connection.targetHandle,
        } : { ...connection, target: node.id };
      referenceGraph.onConnect(resolvedConnection, node, connection.parentId);
    }
    setNodeMenu(null);
    setPendingConnection(null);
  }, [cancelPendingNodeClick, commitUserText, generateAudio, generateImage, generateText, generateVideo, handleGenerationModeChange, handleImageReferenceLimitChange, handleNodeModelChange, handleUnsupported, handleVideoCapabilitiesChange, nodes.length, referenceGraph, setNodes]);
  const getToolbarFlowPosition = useCallback(() => {
    if (!flowInstance || !canvasContainerRef.current) return null;
    const rect = canvasContainerRef.current.getBoundingClientRect();
    const center = flowInstance.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    const visibleNodes = getCanvasStackPresentation(history.getSnapshot().nodes, []).nodes;
    return getCanvasToolbarNodePosition(visibleNodes, center, getCanvasAssetNodeSize(null));
  }, [flowInstance, history]);
  const handleToolbarAddNode = useCallback((type) => {
    if (loading || error) return;
    const position = getToolbarFlowPosition();
    if (!position) return;
    const size = getCanvasAssetNodeSize(null);
    cancelPendingClicks();
    addNode(type, position);
    flowInstance.setCenter(position.x + size.width / 2, position.y + size.height / 2,
      { zoom: flowInstance.getZoom(), duration: 300 });
  }, [addNode, cancelPendingClicks, error, flowInstance, getToolbarFlowPosition, loading]);
  const handleToolbarUpload = useCallback(() => {
    if (loading || error) return;
    const flowPosition = getToolbarFlowPosition();
    if (!flowPosition) return;
    menuUploadTargetRef.current = { flowPosition, session: saveSessionRef.current };
    menuUploadInputRef.current?.click();
  }, [error, getToolbarFlowPosition, loading]);
  const handleToolbarSelectAssets = useCallback(() => {
    if (loading || error) return;
    const flowPosition = getToolbarFlowPosition();
    if (!flowPosition) return;
    setAssetTarget({ flowPosition });
    setAssetPickerOpen(true);
  }, [error, getToolbarFlowPosition, loading]);
  // 双击空白菜单与右键菜单共用入口；右键展开组时带上组归属，素材直接落进该组。
  const openMenuUpload = useCallback((target) => {
    if (!target?.flowPosition) return;
    menuUploadTargetRef.current = { flowPosition: target.flowPosition, parentId: target.parentId, session: saveSessionRef.current };
    menuUploadInputRef.current?.click();
  }, []);
  const openMenuAssetPicker = useCallback((target) => {
    if (!target?.flowPosition) return;
    setAssetTarget({ flowPosition: target.flowPosition, parentId: target.parentId });
    setAssetPickerOpen(true);
  }, []);
  const importAssets = useCallback(async (assets, target = null) => {
    const owner = saveSessionRef.current;
    const session = getAuthSessionGeneration();
    const isCurrentSession = () => saveSessionRef.current === owner && session === getAuthSessionGeneration();
    const replaceSnapshot = target?.purpose === 'replace'
      ? createCanvasReplacementSnapshot(history.getSnapshot().nodes.find((node) => node.id === target.nodeId))
      : null;
    if (target?.purpose === 'replace') {
      const valid = validateCanvasAssetReplacement(history.getSnapshot().nodes, target.nodeId, target.nodeType, assets);
      if (!valid) { showGlobalToast('warning', '替换需要选择一个与当前节点类型一致的有效素材'); return false; }
      assets = [valid];
      assets = await Promise.all(assets.map((asset) => prepareCanvasMediaAsset(asset)));
      if (!isCurrentSession()) return false;
    } else {
      assets = await Promise.all(assets.map((asset) => prepareCanvasMediaAsset(toCanvasAsset(asset, 'video') || asset)));
    }
    if (!canvasContainerRef.current) return false;
    const current = history.getSnapshot().nodes;
    if (target?.purpose === 'replace') {
      if (!isCanvasReplacementTargetCurrent(current, replaceSnapshot)) return false;
      const node = current.find((item) => item.id === target.nodeId);
      const asset = assets[0];
      if (!(asset.file && asset.uploadStatus === 'uploading')) {
        if (!getCanvasPermanentAssetId(asset)) return false;
        const next = applyCanvasAsset(current, target.nodeId, asset);
        if (next === current) return false;
        cancelPendingClicks();
        return setNodes(next);
      }
      const pending = createCanvasReplacementPending(node, assets[0]);
      if (!pending) return false;
      cancelPendingClicks();
      const write = { accepted: false };
      const accepted = setNodes((items) => {
        const next = beginCanvasReplacement(items, replaceSnapshot, pending);
        write.accepted = next !== items;
        return next;
      });
      return accepted !== false && write.accepted;
    }
    if (target?.purpose === 'reference') {
      const result = planCanvasReferenceBatch(current, target.nodeId, assets, target.mode);
      if (!result.allowed) { showGlobalToast('warning', result.message); return false; }
      cancelPendingClicks();
      setNodes(result.nodes);
      return true;
    }
    const anchor = current.find((node) => node.id === target?.nodeId);
    if (target?.nodeId && !anchor) return false;
    const valid = assets.map((asset) => toCanvasAsset(asset, anchor?.type || 'video')).filter(Boolean);
    if (!valid.length) return false;
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    if (!anchor && (!flowInstance || !rect)) return false;
    cancelPendingClicks();
    history.begin();
    let importBounds = null;
    try {
      if (anchor) {
        if (anchor.type === 'video') {
          const videoAsset = valid.find((asset) => asset.asset_type === 'video');
          const upstreamAssets = valid.filter((asset) => asset !== videoAsset);
          let next = videoAsset ? applyCanvasAsset(current, anchor.id, videoAsset) : current;
          // 上传流程先保留完整的素材关系；视频能力限制在生成时统一校验，避免能力异步加载期间误拒绝上传。
          upstreamAssets.forEach((asset) => { next = addCanvasReference(next, anchor.id, asset, 'all'); });
          setNodes(next);
        } else {
          setNodes((items) => applyCanvasAsset(items, anchor.id, valid[0]));
          valid.slice(1).forEach((asset) => {
            const position = getCanvasReferenceNodePosition(history.getSnapshot().nodes, anchor, getCanvasAssetNodeSize(asset));
            addNode(asset.asset_type, position, null, asset);
          });
        }
      } else {
        const center = flowInstance.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
        const imports = planCanvasAssetImport(valid, center, current);
        if (target?.flowPosition && imports.length) {
          const offset = { x: target.flowPosition.x - imports[0].position.x, y: target.flowPosition.y - imports[0].position.y };
          imports.forEach(item => { item.position = { x: item.position.x + offset.x, y: item.position.y + offset.y }; });
        }
        imports.forEach(({ type, position, asset }) => addNode(type, position, null, asset, target?.parentId));
        if (valid.length > 1) importBounds = getCanvasImportBounds(imports.map((item) => ({ ...item.position, ...getCanvasAssetNodeSize(item.asset) })));
      }
      if (valid.length > 1) setNodes((items) => preserveCanvasImportPanels(current, items));
    } finally { history.end(); }
    if (importBounds) {
      const zoom = Math.max(0.01, Math.min(1, (rect.width - 96) / importBounds.width, (rect.height - 160) / importBounds.height));
      flowInstance.setCenter(importBounds.x + importBounds.width / 2, importBounds.y + importBounds.height / 2, { zoom, duration: 300 });
    }
    if (valid.length < assets.length) showGlobalToast('warning', '部分资产缺少可用媒体地址，已跳过');
    return true;
  }, [history, setNodes, cancelPendingClicks, addNode, flowInstance]);
  useEffect(() => { importAssetsRef.current = importAssets; }, [importAssets]);
  useLayoutEffect(() => {
    const owner = saveSessionRef.current;
    const local = () => serializeCanvasDocument(history.getCurrentNodes(), referenceGraph.edges, viewport);
    const current = () => owner === saveSessionRef.current && owner?.canvasId === canvasId;
    syncRef.current = { local, reconcile: async (merged, fresh) => {
      const original = history.getCurrentNodes();
      const byId = new Map(original.map(n => [n.id,n]));
      const before = new Map(canvasDocumentForSave(local()).records.map(r => [r.id,JSON.stringify(r)]));
      const changed = new Set(merged.records.filter(r => before.get(r.id)!==JSON.stringify(r)).map(r=>r.id));
      const states = (fresh.nodeStates || []).filter(state => {
        const node = byId.get(state.nodeId);
        return state.currentResultId && !node?.data.generating && (changed.has(state.nodeId) || state.outputVersion > (node?.data.outputVersion ?? 0));
      });
      states.forEach(state=>changed.add(state.nodeId));
      if (!changed.size && original.length === merged.records.length) return;
      const incoming = readCanvasDocument({...fresh,document:merged}).nodes;
      const updated = await restoreCanvasOutputs(canvasId,incoming.filter(n=>changed.has(n.id)),states,undefined,current);
      const ready = await resolveCanvasDocumentAssets(canvasId,updated,apiResolveCanvasAssetViews,{normalizeMediaUrl:normalizeImageUrl});
      if (!current() || history.getCurrentNodes() !== original) throw new Error('画布仍在编辑，请稍后重试同步');
      const replacements = new Map(ready.map(n=>{
        const position = !byId.has(n.id) && n.type === 'video' && !n.parentId && owner.clipPositions?.read(n.id);
        return [n.id,position ? {...n,position} : n];
      }));
      const accepted = setNodes(incoming.map(n=>{
        const old=byId.get(n.id), next=replacements.get(n.id);
        if (!old || !next) return next || old || n;
        if (old.data.generating) return {...old,position:next.position};
        if (!next.data.nodeResults && old.data.nodeResults) return {...next,data:{...next.data,nodeResults:old.data.nodeResults,outputVersion:old.data.outputVersion}};
        return next;
      }),{record:false,origin:'load'});
      // 回填失败时不能推进版本，否则下一次全量保存会误删服务端新增节点。
      const applied = new Set(history.getCurrentNodes().map(n=>n.id));
      if (accepted === false || incoming.some(n=>!applied.has(n.id))) {
        throw new Error('画布节点尚未完整同步，请稍后重试');
      }
    }};
  },[canvasId,history,referenceGraph.edges,setNodes,viewport,loadedCanvasId]);
  useEffect(() => {
    if (!canvasId || loadedCanvasId !== canvasId || error) return;
    const owner = saveSessionRef.current;
    let busy = false;
    const refresh = async () => {
      if (busy || !owner || owner !== saveSessionRef.current || document.hidden) return;
      busy = true;
      try {
        const revision = await owner.session.refresh(canvasId,()=>syncRef.current.local());
        if (owner === saveSessionRef.current && Number.isInteger(revision)) {
          owner.savedRevision = revision;
          setCanvasRevision(revision);
        }
      } catch (failure) { console.warn('画布同步未完成，保留当前编辑',failure); }
      finally { busy = false; }
    };
    window.addEventListener('focus',refresh);
    return () => window.removeEventListener('focus',refresh);
  },[canvasId,loadedCanvasId,error]);
  const persistCanvas = useCallback(async (allowTextTask = false, submitting = null, saveOptions) => {
    if (!canvasId || loadedCanvasId !== canvasId || error || !Number.isInteger(canvasRevision)
      || saveSessionRef.current?.canvasId !== canvasId) return false;
    const snapshot = history.getSnapshot();
    if (snapshot.nodes.some((node) => awaitingCanvasSubmission(node)
      && !(submitting && ['image', 'video', 'audio'].includes(node.type) && node.data.generating
        && node.data.generationRequestId && !node.data.canvasEditOperation)
      && !(allowTextTask && node.type === "text" && node.data.textSubmission))) return false;
    if (snapshot.nodes.some((node) => {
      const asset = node.data?.asset;
      return asset && ((!asset.asset_id && !asset.liveMaterialAssetId) || asset.uploadStatus === 'uploading' || asset.uploadStatus === 'error');
    })) return false;
    const owner = saveSessionRef.current;
    const session = getAuthSessionGeneration();
    let document;
    const feedback = acknowledgeSaveRef.current;
    feedback?.start?.();
    let result;
    try {
      await owner.session.recover();
      await owner.session.mutate(async (accept) => {
        let retry;
        let attempts = 0;
        do {
          retry = false;
          await syncCanvasTextEdits({ canvasId, nodes: history.getCurrentNodes(), api: canvasTextApi,
            operations: owner.textEdits, accept,
            check: () => { if (saveSessionRef.current !== owner || session !== getAuthSessionGeneration()) throw new Error('画布会话已结束'); },
            apply: (original, synced) => setNodes(items => items.map(node => {
              if (node.id !== original.id) return node;
              if (node.data.nodeResults !== original.data.nodeResults) {
                retry = true;
                return { ...node, data: { ...node.data, outputVersion: synced.data.outputVersion } };
              }
              return { ...node, data: { ...node.data, content: synced.data.content, nodeResults: synced.data.nodeResults, outputVersion: synced.data.outputVersion } };
            }), { record: false, origin: 'system' }),
          });
          if (retry && ++attempts >= 3) throw new Error('文本仍在编辑，已保留草稿，请稍后重试保存');
        } while (retry);
      });
      document = serializeCanvasDocument(history.getCurrentNodes(), referenceGraph.edges, viewport);
      result = await owner.session.save(canvasId, canvasRevision, document, saveOptions);
    } catch (saveError) {
      if (saveSessionRef.current !== owner || session !== getAuthSessionGeneration()) throw saveError;
      const unavailableAssetIds = getCanvasUnavailableAssetIds(saveError);
      if (!unavailableAssetIds.length) {
        feedback?.fail?.();
        throw saveError;
      }
      try {
        const currentNodes = history.getCurrentNodes();
        if (currentNodes.some(node => node.data.pendingMediaCopy && unavailableAssetIds.includes(node.data.asset?.asset_id))) {
          throw new Error('目标画布暂时无法使用复制的音视频素材，已保留本地节点，请稍后重试保存', { cause: saveError });
        }
        const cleanedNodes = removeUnavailableCanvasReferences(currentNodes, unavailableAssetIds);
        if (cleanedNodes === currentNodes) {
          feedback?.fail?.();
          throw saveError;
        }
        setNodes(cleanedNodes, { record: false, origin: 'system' });
        document = serializeCanvasDocument(cleanedNodes, referenceGraph.edges, viewport);
        result = await owner.session.save(canvasId, canvasRevision, document);
      } catch (retryError) {
        if (retryError !== saveError && saveSessionRef.current === owner
          && session === getAuthSessionGeneration()) feedback?.fail?.();
        throw retryError;
      }
    }
    if (saveSessionRef.current !== owner || session !== getAuthSessionGeneration()) return false;
    try {
      await owner.session.mutate(async () => {
        const submitted = new Set(document.records.map(record => record.id));
        let savedCanvas;
        for (const node of history.getCurrentNodes()) {
          if (!submitted.has(node.id) || !pendingMediaResults(node).length) continue;
          const current = () => {
            const live = history.getCurrentNodes().find(item => item.id === node.id);
            return saveSessionRef.current === owner && session === getAuthSessionGeneration()
              && !!live && live.data.nodeResults === node.data.nodeResults
              && live.data.asset?.asset_id === node.data.asset?.asset_id;
          };
          if (node.data.pendingMediaCopy) savedCanvas ??= await apiGetCanvasDocument(canvasId);
          const state = await syncMediaResults(node,
            options => apiCanvasNodeResults(canvasId, node.id, options),
            (assetId, version) => appendImportedCanvasResult(canvasId, node.id, { assetId }, version), current, savedCanvas);
          if (!current()) throw new Error('节点内容已变化，请重新保存');
          setNodes(items => items.map(item => {
            if (item.id !== node.id || item.data.nodeResults !== node.data.nodeResults || item.data.asset?.asset_id !== node.data.asset?.asset_id) return item;
            const remote = projectRemoteOutputs(item, state);
            const data = { ...remote.data, asset: item.data.asset };
            delete data.pendingMediaCopy;
            return { ...remote, data };
          }), { record: false, origin: 'system' });
          if (node.data.pendingMediaCopy) {
            const live = history.getCurrentNodes().find(item => item.id === node.id);
            if (live && !live.data.asset?.url) void resolvePreviewAssets([live], [live.id]);
          }
        }
      });
    } catch (failure) {
      feedback?.fail?.();
      throw failure;
    }
    if (saveSessionRef.current !== owner || session !== getAuthSessionGeneration()) return false;
    feedback?.(document);
    owner.clipPositions?.saved(document.records);
    if (Number.isInteger(result?.revision)) { owner.savedRevision = result.revision; setCanvasRevision(result.revision); }
    return true;
  }, [canvasId, loadedCanvasId, error, canvasRevision, history, referenceGraph.edges, viewport, setNodes, resolvePreviewAssets]);
  useLayoutEffect(() => {
    const activeOwner = saveSessionRef.current;
    textBridgeRef.current = { canvasId, current: () => activeOwner === saveSessionRef.current,
      trackVideoEdit: job => activeOwner.trackVideoEdit(job),
      revision: () => activeOwner?.savedRevision, ready: loadedCanvasId === canvasId && !error, getNodes: history.getCurrentNodes,
      acceptTextResult: (id, state) => setNodes(items => items.map(node =>
        node.id === id ? projectRemoteOutputs(node, state) : node), { record: false, origin: 'system' }),
      async acceptMediaResult(id, asset, { operation }) {
        const state = await apiCanvasNodeResults(canvasId, id);
        const selected = state.batches.flatMap(batch => batch.outputs).find(result => result.resultId === state.currentResultId);
        if (activeOwner !== saveSessionRef.current || selected?.assetId !== asset.asset_id) throw new Error('节点结果已变化，请刷新画布');
        let applied = false;
        const accepted = setNodes(items => items.map(node => {
          if (node.id !== id || node.data.canvasEditOperation !== operation) return node;
          const updated = projectRemoteOutputs(node, state);
          applied = true;
          return { ...updated, data: { ...updated.data, asset, resultAssetViews: { ...node.data.resultAssetViews, [asset.asset_id]: asset } } };
        }), { record: false, origin: 'system' });
        if (!applied || accepted === false) throw new Error('节点结果已更新，请重新打开画布');
      },
      enqueueSubmission: action => {
        const operation = (activeOwner.submissions || Promise.resolve()).then(action);
        activeOwner.submissions = operation.catch(() => {});
        return operation;
      },
      persist: persistCanvas, mutate: (action) => {
        const owner = saveSessionRef.current;
        if (!owner || owner.canvasId !== canvasId) throw new Error("画布会话已结束");
        return owner.session.mutate(action);
      } };
  }, [canvasId, loadedCanvasId, error, history.getCurrentNodes, persistCanvas, setNodes]);
  const leaveCanvas = async (action) => {
    if (action && (example || await autosave.prepareLeave())) action();
  };
  const privateList = useCanvasList({ canvas: example ? null : canvas, persistCanvas, prepareLeave: () => autosave.prepareLeave(), onSelectCanvas, onBackProjects,
    onRenamed: (title, revision) => { setCanvas((current) => ({ ...current, title })); setCanvasRevision(revision); } });
  const reportSaveError = canvasFiles.reportSaveError;
  const canvasList = example ? { items: example.data.canvases, archived: [], select: onSelectCanvas,
    create: edit, rename: edit, duplicate: edit, remove: edit } : privateList;
  const addHistoryAssetToCanvas = useCallback(async (asset) => {
    if (loading || error || !flowInstance || !canvasContainerRef.current) return false;
    const importAsset = getCanvasGenerationImportAsset(asset);
    if (!importAsset) {
      showGlobalToast('该历史素材当前不可用，无法添加到画布', 'error');
      return false;
    }
    const prepared = await prepareCanvasMediaAsset(toCanvasAsset(importAsset, importAsset.asset_type));
    if (!prepared || !getCanvasPermanentAssetId(prepared)) {
      showGlobalToast('生成历史缺少可导入的媒体文件', 'error');
      return false;
    }
    const rect = canvasContainerRef.current.getBoundingClientRect();
    const center = flowInstance.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    const size = getCanvasAssetNodeSize(prepared);
    const position = getCanvasViewportCenterNodePosition(history.getSnapshot().nodes, center, size);
    cancelPendingClicks();
    const node = createCanvasNode(prepared.asset_type, position);
    node.data.persistenceState = 'draft';
    const committed = commitCanvasMediaOutput(node, prepared, 'upload', 'history-' + crypto.randomUUID());
    setNodes((current) => appendCanvasNode(current, committed));
    flowInstance.setCenter(position.x + size.width / 2, position.y + size.height / 2,
      { zoom: flowInstance.getZoom(), duration: 300 });
    showGlobalToast('success', '已添加到画布');
    return true;
  }, [cancelPendingClicks, error, flowInstance, history, loading, setNodes]);
  const autosave = useCanvasAutosave({ canvasId, onSaveError: reportSaveError, enabled: !example && loadedCanvasId === canvasId && !error,
    nodes, edges: referenceGraph.edges, viewport, persist: persistCanvas, paused: canvasList.busy, acknowledgeRef: acknowledgeSaveRef });
  const uploadFiles = useCallback(async (files, target = null) => {
    const owner = saveSessionRef.current;
    const session = getAuthSessionGeneration();
    const isCurrent = () => saveSessionRef.current === owner && session === getAuthSessionGeneration();
    const replaceSnapshot = target?.purpose === 'replace'
      ? createCanvasReplacementSnapshot(history.getSnapshot().nodes.find((node) => node.id === target.nodeId))
      : null;
    if (target?.purpose === 'replace' && (!replaceSnapshot || replaceSnapshot.type !== target.nodeType
      || files.length !== 1 || !getCanvasMediaFileType(files[0], target.nodeType)
      || !validateCanvasAssetReplacement(history.getSnapshot().nodes, target.nodeId, target.nodeType, [{
        asset_type: getCanvasMediaFileType(files[0], target.nodeType), url: 'blob:replace-validation',
      }]))) {
      showGlobalToast('warning', '替换需要上传一个与当前节点类型一致的文件');
      return false;
    }
    const validFiles = files.filter((file) => getCanvasMediaFileType(file, 'all'));
    if (!validFiles.length) {
      showGlobalToast('warning', '请选择有效的图片、视频或音频文件');
      return;
    }
    if (validFiles.length !== files.length) showGlobalToast('warning', '已跳过不支持的文件');
    const assets = validFiles.map((file) => ({
      name: file.name,
      asset_type: getCanvasMediaFileType(file, 'all'),
      url: URL.createObjectURL(file),
      previewUrl: null,
      source: 'local-upload',
      uploadStatus: 'uploading',
      uploadError: null,
      file,
    }));
    let imported;
    if (target?.purpose === 'replace') {
      const prepared = await Promise.all(assets.map((asset) => prepareCanvasMediaAsset(asset)));
      if (!isCurrent() || !isCanvasReplacementTargetCurrent(history.getSnapshot().nodes, replaceSnapshot)) {
        assets.forEach((asset) => URL.revokeObjectURL(asset.url));
        return false;
      }
      imported = importAssetsRef.current?.(prepared, { nodeId: target.nodeId, nodeType: target.nodeType, purpose: 'replace' });
      imported = await imported;
    } else imported = await importAssets(assets, target);
    if (target?.purpose === 'replace') {
      if (!imported || !isCurrent()) {
        assets.forEach((asset) => URL.revokeObjectURL(asset.url));
        return false;
      }
      const targetNode = history.getSnapshot().nodes.find((node) => node.id === target.nodeId);
      if (!targetNode || targetNode.type !== target.nodeType) {
        assets.forEach((asset) => URL.revokeObjectURL(asset.url));
        return false;
      }
      const pending = history.getSnapshot().nodes.find((node) => node.id === target.nodeId)?.data.pendingCanvasUpload;
      if (!pending || pending.owner !== 'page-replace' || pending.asset.url !== assets[0].url) {
        assets.forEach((asset) => URL.revokeObjectURL(asset.url));
        return false;
      }
      try {
        const uploaded = await (assets[0].asset_type === 'image'
          ? ensureCanvasImageAsset(assets[0], { projectId: canvas?.project_id, canvasId })
          : uploadCanvasAsset(assets[0].file, assets[0].asset_type, { projectId: canvas?.project_id, canvasId }));
        if (!isCurrent()) return false;
        const write = { accepted: false };
        const accepted = setNodes((current) => {
          const next = finishCanvasPendingUpload(current, target.nodeId, pending, uploaded);
          write.accepted = next !== current;
          return next;
        });
        if (accepted === false || !write.accepted) return false;
        const committed = history.getSnapshot().nodes.find((node) => node.id === target.nodeId);
        if (committed?.data?.nodeResults?.currentResultId !== `${pending.operationId}-result`) return false;
        showGlobalToast('success', '替换成功');
        try { if (isCurrent()) await persistCanvas(); }
        catch (saveError) { if (isCurrent()) reportSaveError(saveError); }
        return true;
      } catch (uploadError) {
        if (isCurrent()) {
          setNodes((current) => finishCanvasPendingUpload(current, target.nodeId, pending, null, uploadError));
          showGlobalToast('error', `替换上传失败：${uploadError.message}`);
        }
        return false;
      } finally {
        URL.revokeObjectURL(assets[0].url);
      }
    }
    if (!imported) {
      assets.forEach((asset) => URL.revokeObjectURL(asset.url));
      return false;
    }
    if (!isCurrent()) return false;
    const importedNodes = history.getSnapshot().nodes.filter((node) => assets.some((asset) => target?.purpose === 'replace'
      ? (node.data?.pendingCanvasUpload?.asset?.url === asset.url || node.data?.asset?.url === asset.url)
      : node.data?.asset?.url === asset.url));
    const outcomes = await Promise.all(assets.map(async (asset) => {
      const node = importedNodes.find((item) => target?.purpose === 'replace'
        ? (item.data?.pendingCanvasUpload?.asset?.url === asset.url || item.data?.asset?.url === asset.url)
        : item.data?.asset?.url === asset.url);
      if (!node) return;
      try {
        const uploaded = await (asset.asset_type === 'image'
          ? ensureCanvasImageAsset(asset, { projectId: canvas?.project_id, canvasId })
          : uploadCanvasAsset(asset.file, asset.asset_type, { projectId: canvas?.project_id, canvasId }));
        if (!isCurrent()) return;
        const writeResult = { accepted: false };
        const accepted = setNodes((current) => {
          const result = current.map((item) => item.id === node.id && item.data?.asset?.url === asset.url
            ? { ...item, data: { ...item.data, asset: { ...item.data.asset, ...uploaded, file: undefined } } }
            : item);
          writeResult.accepted = result !== current;
          return result;
        });
        if (accepted === false || !writeResult.accepted) return;
        return true;
      } catch (uploadError) {
        if (!isCurrent()) return;
        setNodes((current) => {
          return current.map((item) => item.id === node.id && item.data?.asset?.url === asset.url
            ? { ...item, data: { ...item.data, asset: { ...item.data.asset, uploadStatus: 'error', uploadError: uploadError.message } } }
            : item);
        });
        return { name: asset.name, message: uploadError.message };
      }
    }));
    if (!isCurrent()) return;
    const failures = outcomes.filter((result) => result && result !== true);
    const succeeded = outcomes.filter((result) => result === true).length;
    if (failures.length) {
      showGlobalToast('error', `上传失败${failures.length}个，已成功${succeeded}个：${failures.map((item) => `${item.name}：${item.message}`).join('；')}`);
    } else if (succeeded) {
      showGlobalToast('success', '上传成功');
    }
    try {
      if (isCurrent()) await persistCanvas();
    } catch (saveError) {
      if (isCurrent()) reportSaveError(saveError);
    }
    return undefined;
  }, [canvas, history, importAssets, persistCanvas, setNodes, reportSaveError]);
  useEffect(() => { uploadFilesRef.current = uploadFiles; }, [uploadFiles]);
  const handleCanvasDrop = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    const files = [...(event.dataTransfer?.files || [])];
    if (files.length) uploadFiles(files);
  }, [uploadFiles]);
  const handleCanvasDragOver = useCallback((event) => {
    if (event.dataTransfer?.types?.includes('Files')) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  }, []);
  const handlePaneDoubleClick = useCallback((event) => {
    if (!flowInstance || !event.target.classList.contains('react-flow__pane')) return;
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    const screen = getCanvasNodeMenuPosition(event, { width: window.innerWidth, height: window.innerHeight }, { width: 180, height: 240 });
    setNodeMenu({ screen, flowPosition: flowInstance.screenToFlowPosition({ x: event.clientX, y: event.clientY }) });
  }, [flowInstance]);
  const getConnectionTarget = useCallback((event) => {
    if (!event || typeof event.clientX !== 'number' || typeof event.clientY !== 'number') return null;
    const element = document.elementFromPoint(event.clientX, event.clientY);
    const nodeElement = element?.closest?.('.react-flow__node[data-id]');
    return nodeElement?.getAttribute('data-id') || null;
  }, []);
  const handleConnectStart = useCallback((_, { nodeId, handleType }) => {
    setNodeMenu(null);
    setPendingConnection(null);
    setConnectingNodeId(nodeId);
    setConnectingHandleType(handleType || '');
    setConnectionTargetId(null);
    setConnectionTargetStatus('');
  }, []);
  const handleUpstreamConnectStart = useCallback((nodeId, event) => {
    if (activeTool === 'hand' || event.button !== 0) return;
    cancelPendingClicks();
    setNodeMenu(null);
    setPendingConnection(null);
    setConnectingNodeId(null);
    setConnectingHandleType('');
    setConnectionTargetId(null);
    setConnectionTargetStatus('');
    const rect = canvasContainerRef.current?.getBoundingClientRect();
    setUpstreamConnection({ nodeId, pointerId: event.pointerId,
      pointer: { x: event.clientX, y: event.clientY },
      start: getLeftPortCenter(nodeId, rect),
      end: { x: event.clientX - (rect?.left || 0), y: event.clientY - (rect?.top || 0) },
    });
  }, [activeTool, cancelPendingClicks]);
  useEffect(() => {
    if (!connectingNodeId) return undefined;
    const handlePointerMove = (event) => {
      const targetId = getConnectionTarget(event);
      const source = grouping.nodes.find((node) => node.id === connectingNodeId);
      const target = grouping.nodes.find((node) => node.id === targetId);
      if (!source || !target || target.id === source.id || connectingHandleType !== 'source') {
        setConnectionTargetId(null);
        setConnectionTargetStatus('');
        return;
      }
      const connection = { source: source.id, sourceHandle: `${source.type}-output`, target: target.id, targetHandle: target.data?.ports?.input?.id };
      setConnectionTargetId(target.id);
      setConnectionTargetStatus(referenceGraph.isValidConnection(connection) ? 'valid' : 'invalid');
    };
    window.addEventListener('pointermove', handlePointerMove);
    return () => window.removeEventListener('pointermove', handlePointerMove);
  }, [connectingHandleType, connectingNodeId, getConnectionTarget, grouping.nodes, referenceGraph]);
  const resolveUpstreamTarget = useCallback((event, currentNodeId) => {
    const targetId = getConnectionTarget(event);
    const currentNode = grouping.nodes.find((node) => node.id === currentNodeId);
    const sourceNode = grouping.nodes.find((node) => node.id === targetId);
    return resolveCanvasLeftConnection(currentNode, sourceNode, referenceGraph.isValidConnection);
  }, [getConnectionTarget, grouping.nodes, referenceGraph]);
  const finishUpstreamConnection = useCallback((event) => {
    if (!upstreamConnection) return;
    const currentNode = grouping.nodes.find((node) => node.id === upstreamConnection.nodeId);
    const hoveredId = getConnectionTarget(event);
    const connection = resolveUpstreamTarget(event, upstreamConnection.nodeId);
    if (connection) {
      referenceGraph.onConnect(connection);
      clearPendingConnection();
      return;
    }
    const group = grouping.nodes.find((node) => node.id === hoveredId && node.type === 'canvasGroup' && !node.data.stacked);
    if (!currentNode || (hoveredId && !group) || !event.target?.closest?.('.react-flow')) {
      clearPendingConnection();
      return;
    }
    const clientX = event?.clientX ?? upstreamConnection.pointer.x;
    const clientY = event?.clientY ?? upstreamConnection.pointer.y;
    setPendingConnection({
      direction: 'upstream',
      parentId: group?.id,
      currentNodeId: currentNode.id,
      targetHandle: currentNode.data?.ports?.input?.id,
      screen: getCanvasNodeMenuPosition({ clientX, clientY }, { width: window.innerWidth, height: window.innerHeight }),
      flowPosition: flowInstance?.screenToFlowPosition({ x: clientX, y: clientY }) || { x: 0, y: 0 },
    });
    setUpstreamConnection(null);
    setConnectionTargetId(null);
  }, [clearPendingConnection, flowInstance, getConnectionTarget, grouping.nodes, referenceGraph, resolveUpstreamTarget, upstreamConnection]);
  useEffect(() => {
    if (!upstreamConnection) return undefined;
    const handlePointerMove = (event) => {
      if (event.pointerId !== upstreamConnection.pointerId) return;
      const rect = canvasContainerRef.current?.getBoundingClientRect();
      const start = getLeftPortCenter(upstreamConnection.nodeId, rect);
      setUpstreamConnection((current) => current ? { ...current, start,
        pointer: { x: event.clientX, y: event.clientY },
        end: { x: event.clientX - (rect?.left || 0), y: event.clientY - (rect?.top || 0) },
      } : current);
      const connection = resolveUpstreamTarget(event, upstreamConnection.nodeId);
      const hoveredId = getConnectionTarget(event);
      const targetId = hoveredId === upstreamConnection.nodeId ? null : hoveredId;
      setConnectionTargetId(targetId || null);
      setConnectionTargetStatus(targetId ? (connection ? 'valid' : 'invalid') : '');
    };
    const handlePointerUp = (event) => {
      if (event.pointerId === upstreamConnection.pointerId) finishUpstreamConnection(event);
    };
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') clearPendingConnection();
    };
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', clearPendingConnection);
    window.addEventListener('blur', clearPendingConnection);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', clearPendingConnection);
      window.removeEventListener('blur', clearPendingConnection);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [clearPendingConnection, finishUpstreamConnection, getConnectionTarget, resolveUpstreamTarget, upstreamConnection]);
  const handleConnectEnd = useCallback((event, connectionState) => {
    const source = typeof connectionState?.from === 'string' ? connectionState.from : connectionState?.fromNode?.id || connectingNodeId;
    const sourceNode = grouping.nodes.find((node) => node.id === source);
    const sourceHandle = connectionState?.fromHandle?.id || (connectingHandleType === 'source' ? `${sourceNode?.type || 'text'}-output` : '');
    const targetFromState = typeof connectionState?.to === 'string' ? connectionState.to : connectionState?.to?.id || connectionState?.toNode?.id;
    const targetId = targetFromState || getConnectionTarget(event);
    const hit = grouping.nodes.find((node) => node.id === targetId);
    const group = hit?.type === 'canvasGroup' && !hit.data.stacked ? hit : null;
    const target = group ? null : hit;
    const connection = { source, sourceHandle, target: target?.id, targetHandle: target?.data?.ports?.input?.id };
    if (source && target && target.id !== source && referenceGraph.isValidConnection(connection)) {
      if (!connectionState?.isValid) referenceGraph.onConnect(connection);
      clearPendingConnection();
      return;
    }
    if (!source || connectingHandleType !== 'source' || target) {
      // 能力未加载时 imageReferenceLimit 为 undefined（未知）：不误报「不支持图片参考」。
      if (source && target && sourceNode?.type === 'image' && target.type === 'image'
        && Number.isInteger(target.data?.imageReferenceLimit)) {
        showGlobalToast(target.data?.imageReferenceLimit > 0
          ? `当前图片模型最多支持 ${target.data.imageReferenceLimit} 张参考图，无法继续连接`
          : '当前图片模型不支持图片参考，无法连接图片节点', 'error');
      }
      clearPendingConnection();
      return;
    }
    const clientX = event?.clientX ?? connectionState?.pointer?.x ?? 0;
    const clientY = event?.clientY ?? connectionState?.pointer?.y ?? 0;
    const containerRect = canvasContainerRef.current?.getBoundingClientRect();
    const lineStart = getPortCenter(source, 'right', containerRect);
    const lineEnd = { x: clientX - (containerRect?.left || 0), y: clientY - (containerRect?.top || 0) };
    setPendingConnection({
      source,
      sourceHandle,
      parentId: group?.id,
      screen: getCanvasNodeMenuPosition({ clientX, clientY }, { width: window.innerWidth, height: window.innerHeight }),
      flowPosition: flowInstance?.screenToFlowPosition({ x: clientX, y: clientY }) || { x: 0, y: 0 },
      linePath: getPendingConnectionPath(lineStart, lineEnd),
    });
    setConnectingNodeId(null);
    setConnectingHandleType('');
    setConnectionTargetId(null);
    setConnectionTargetStatus('');
  }, [clearPendingConnection, connectingHandleType, connectingNodeId, flowInstance, getConnectionTarget, grouping.nodes, referenceGraph]);
  const pendingSource = pendingConnection?.direction === 'upstream'
    ? grouping.nodes.find((node) => node.id === pendingConnection.currentNodeId)
    : pendingConnection && grouping.nodes.find((node) => node.id === pendingConnection.source);
  const pendingMenuItems = pendingSource
    ? CANVAS_NODE_MENU_ITEMS.filter((item) => (pendingConnection.direction === 'upstream'
      ? getCanvasUpstreamTypes(pendingSource.type).includes(item.value)
      : CANVAS_DOWNSTREAM_TYPES[pendingSource.type]?.includes(item.value)))
    : [];
  useEffect(() => {
    if (!pendingConnection) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === 'Escape') clearPendingConnection();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [clearPendingConnection, pendingConnection]);
  const handleNodeClick = (event, node) => {
    if (event.target.closest('.canvas-creation-panel')) return;
    pendingNodeClicksRef.current.forEach((timer, nodeId) => {
      window.clearTimeout(timer);
      pendingNodeClicksRef.current.delete(nodeId);
    });
    if (activeTool === 'hand') return;
    const selectionId = grouping.resolveSelectionId(node);
    if (event.metaKey || event.ctrlKey || event.shiftKey) {
      // 修饰键选择由 CanvasSelectionInteraction 在捕获阶段统一处理。
      return;
    }
    if (node.type === 'clipOutput') {
      if (node.selectable) setNodes(current=>setCanvasSelection(current, []));
      return;
    }
    clearClipSelection();
    if (selectionId !== node.id || node.type === 'canvasGroup') {
      setNodes((current) => setCanvasSelection(current, [selectionId]));
      return;
    }
    if (node.type !== 'text') {
      setNodes((current) => updateSelectedNode(current, node.id));
      return;
    }
    const timer = window.setTimeout(() => {
      pendingNodeClicksRef.current.delete(node.id);
      setNodes((current) => updateSelectedNode(current, node.id));
    }, CANVAS_SINGLE_CLICK_DELAY);
    pendingNodeClicksRef.current.set(node.id, timer);
  };
  // React Flow 会给可拖动节点自动添加 nopan；触控板滚动需要临时放行卡片事件，输入区域仍由 nowheel 保持隔离。
  const handleCanvasWheelCapture = useCallback((event) => {
    const target = event.target instanceof Element ? event.target : null;
    if (!target || target.closest('.nowheel')) return;
    const nodeElement = target.closest('.react-flow__node');
    if (!nodeElement?.classList.contains('nopan')) return;
    nodeElement.classList.remove('nopan');
    window.requestAnimationFrame(() => {
      if (nodeElement.isConnected) nodeElement.classList.add('nopan');
    });
  }, []);

  const pageNodes = usePageNodes(presentation.nodes, {
    canvasId, example, viewportZoom, connectionTargetId, connectionTargetStatus, connectingNodeId, connectingHandleType,
    upstreamId: upstreamConnection?.nodeId, menuId: nodeActions.menu?.id, protectedIds: operationLocks.upstreamProtected,
    upstreamUpdatedIds, upstreamUpdateKeys, resultHintCounts, resultMediaRevisions, tasksByNode, refreshVideoSource,
  }, {
    acknowledgeResultHint, onSelectResult, retryResultMedia, setNodes, handleNodeModelChange, handleNodeAssetChange, handleNodeSelectAsset, cancelPendingClicks, handleUpstreamConnectStart, handleImageReferenceLimitChange, handleVideoCapabilitiesChange, handleGenerationModeChange, generateText, generateImage, generateVideo, generateAudio, edit, cancelPendingNodeClick, commitUserText, setMediaPreview, clearPendingConnection, setNodeMenu,
    openImage: imageEdits.open, openVideo: videoEdits.open, enterNode: grouping.enterNode, cancelText: textTasks.cancel, more: nodeActions.onMore, closeMenu: nodeActions.closeMenu, openText: textEditor.open,
  }, (node, handlers) => ({ ...node, data: { ...node.data, moreOpen: nodeActions.menu?.id === node.id, upstreamProtected: operationLocks.upstreamProtected.has(node.id), upstreamUpdated: upstreamUpdatedIds.has(node.id), upstreamUpdateKey: upstreamUpdateKeys.get(node.id), resultHintCount: resultHintCounts[node.id], onAcknowledgeResultHint: (...args) => handlers.current.acknowledgeResultHint(...args), onSelectResult: (...args) => handlers.current.onSelectResult(...args), onRetryMedia: (...args) => handlers.current.retryResultMedia(...args), resultMediaRevisions: resultMediaRevisions[node.id] || {}, onPromptChange: (nodeId, prompt, promptSnapshot) => handlers.current.setNodes((current) => current.map((item) => item.id === nodeId ? { ...item, data: { ...item.data, prompt, promptSnapshot } } : item)), onModelChange: (...args) => handlers.current.handleNodeModelChange(...args), onAssetChange: (...args) => handlers.current.handleNodeAssetChange(...args), onSelectAsset: (...args) => handlers.current.handleNodeSelectAsset(...args), viewportZoom, onRenameStart: (...args) => handlers.current.cancelPendingClicks(...args), onRename: (label) => handlers.current.setNodes((current) => current.map((item) => item.id === node.id ? { ...item, data: { ...item.data, label } } : item)), connectionTarget: node.id === connectionTargetId, connectionTargetStatus: node.id === connectionTargetId ? connectionTargetStatus : '', connectingType: node.id === connectingNodeId ? connectingHandleType : (node.id === upstreamConnection?.nodeId ? 'target' : ''), onUpstreamConnectStart: (...args) => handlers.current.handleUpstreamConnectStart(...args), onImageReferenceLimitChange: (...args) => handlers.current.handleImageReferenceLimitChange(...args), onVideoCapabilitiesChange: (...args) => handlers.current.handleVideoCapabilitiesChange(...args), onGenerationModeChange: (...args) => handlers.current.handleGenerationModeChange(...args), ...(node.type === 'text' ? { onGenerate: (...args) => handlers.current.generateText(...args), onCancelText: () => handlers.current.cancelText([node.id]).catch((failure) => showGlobalToast(failure.message, "error")),
          onMore: (rect) => { handlers.current.clearPendingConnection(); handlers.current.more(node.id, rect); },
          onEditContent: (id) => { handlers.current.clearPendingConnection(); handlers.current.setNodeMenu(null); handlers.current.closeMenu(); handlers.current.openText(id); },
          onContentChange: (nodeId, content) => handlers.current.commitUserText(nodeId, content),
          onCancelPendingClick: (...args) => handlers.current.cancelPendingNodeClick(...args), onEnterEditing: (...args) => handlers.current.enterNode(...args) } : node.type === 'image' ? { onGenerate: (...args) => handlers.current.generateImage(...args), onImageEdit: (...args) => handlers.current.openImage(...args), onMore: (rect) => { handlers.current.clearPendingConnection(); handlers.current.more(node.id, rect); }, onPreview: (asset) => handlers.current.setMediaPreview({ asset, nodeType: node.type }) } : node.type === 'video' ? { onGenerate: (...args) => handlers.current.generateVideo(...args), onVideoEdit: (...args) => handlers.current.openVideo(...args), refreshVideoSource, onMore: (rect) => { handlers.current.clearPendingConnection(); handlers.current.more(node.id, rect); }, onPreview: (asset) => handlers.current.setMediaPreview({ asset, nodeType: node.type }) } : node.type === 'audio' ? { onGenerate: (...args) => handlers.current.generateAudio(...args), onMore: (rect) => { handlers.current.clearPendingConnection(); handlers.current.more(node.id, rect); } } : node.type === 'clip' ? {
            onMore: (rect) => { handlers.current.clearPendingConnection(); handlers.current.more(node.id, rect); },
          } : {}),
          downloadCanvasId: example ? null : canvasId,
          refreshMediaSource: example ? undefined : refreshMediaSource,
          ...(node.type === 'video' && !example && { videoTasks: tasksByNode.get(node.id) || [] }),
          ...(example && { onGuestLogin: (...args) => handlers.current.edit(...args), creationPanelOpen: node.selected && !node.data.editing,
            onGenerate: (...args) => handlers.current.edit(...args), onImageEdit: (...args) => handlers.current.edit(...args), onVideoEdit: (...args) => handlers.current.edit(...args), onAssetChange: (...args) => handlers.current.edit(...args), onSelectAsset: (...args) => handlers.current.edit(...args),
            onContentChange: (id, content) => handlers.current.setNodes(current => current.map(item => item.id === id ? { ...item, data: { ...item.data, content } } : item)),
            onUpload: (...args) => handlers.current.edit(...args), onDelete: (...args) => handlers.current.edit(...args) }) } }));
  const persistClip = action => persistCanvas(false, null, {
    reuseUnchanged: ['download', 'jypack', 'exit'].includes(action),
  });
  return <div data-text-editing={Boolean(textEditor.session)} className="relative h-screen w-screen overflow-hidden bg-surface-base text-text-primary [font-synthesis:none] antialiased">
    {autosave.confirmation && <CertificationDialog manageFocus title="确定离开画布吗？"
      description="未保存的修改、未完成的上传或尚未提交的任务可能会丢失。已提交的生成任务将在后台继续执行。"
      confirmText="仍然离开" {...autosave.confirmation} />}
    {imageEdits.editor && <CanvasImageEditor key={`${imageEdits.editor.card.imageUrl}:${imageEdits.editor.mode}`} editor={imageEdits.editor} refresh={refreshMediaSource} onClose={imageEdits.close} />}
    {videoEdits.editor && <CanvasVideoEditor key={`${videoEdits.editor.videoUrl}:${videoEdits.editor.mode}`} editor={videoEdits.editor} onClose={videoEdits.close} />}
    <CanvasFileInput pickerRef={canvasFiles.pickerRef} chooseFolder={canvasFiles.chooseFolder} inputRef={canvasFiles.inputRef} onChange={canvasFiles.importFile} progress={canvasFiles.progress} />
    <CanvasProjectHeader saveStatus={autosave.status} projectName={headerProject} canvasName={headerTitle} onBackHome={() => leaveCanvas(onBackHome)} onBackProjects={() => leaveCanvas(onBackProjects)} onImport={example ? edit : canvasFiles.open} onRename={example ? edit : renameProject}
      canvases={canvasList.items}
      activeCanvasId={canvasId}
      canvasListBusy={canvasList.busy || loading || !!error}
      onSelectCanvas={canvasList.select}
      onCreateCanvas={canvasList.create}
      onRenameCanvas={canvasList.rename} onDuplicateCanvas={canvasList.duplicate} onDeleteCanvas={canvasList.remove} />
    {example ? <div className="absolute right-[24px] top-[18px] z-50"><LoginButton onClick={edit} /></div>
      : <CanvasUserMenu currentUser={currentUser} onLogout={() => leaveCanvas(handleLogout)} onOpenProfile={() => setProfileOpen(true)}
        storageUsage={storageUsage} storageError={storageError} onRefreshStorage={onRefreshStorage} onGoToAssets={() => leaveCanvas(onGoToAssets)} />}
    {restoringClip ? clipLoadingView : !loading && !error && !example && clipSession && nodes.some(n => n.id === clipSession.id && n.type === 'clip' && n.data.clip) && <Suspense fallback={clipLoadingView}>
      <ClipWorkspace key={`${canvasId}:${clipSession.id}`} session={clipSession} nodes={nodes} setNodes={setNodes} persist={persistClip} canvasId={canvasId} projectId={canvas?.project_id} refreshVideoSource={refreshVideoSource} close={() => changeClip(null)}
        retryDuration={id => probes.retry(id, setNodes)}
        projectName={headerProject} canvasName={headerTitle} saveStatus={autosave.status} notify={showGlobalToast}
        onBackHome={() => leaveCanvas(onBackHome)}
        exportClip={async (id, project, destination) => {
          if (!project.segments.some(s => s.type !== 'subtitle')) throw new Error('请先添加图片、视频或音频片段');
          const owner = saveSessionRef.current;
          const saved = await persistClip(destination);
          if (!saved || owner !== saveSessionRef.current || !Number.isInteger(owner.savedRevision)) throw new Error('工程尚未保存，请稍后重试');
          if (destination === 'canvas') return owner.exports.start(id, owner.savedRevision);
          return owner.savedRevision;
        }} />
    </Suspense>}
    <div ref={canvasContainerRef} inert={Boolean(clipSession)} className="absolute inset-0 bg-[#121212]">
      <ClipContext.Provider value={{ nodes, open: id => example ? edit() : changeClip(id) }}>
      <CanvasFlow viewport={viewport} onCommit={setViewport} onZoom={setViewportZoom} suspended={Boolean(clipSession)} minZoom={example ? 0.001 : 0.2} maxZoom={3}
        data-fitting-example={fittingExample || undefined}
        onlyRenderVisibleElements={presentation.nodes.length >= 50}
        onDragOver={event => {
          handleCanvasDragOver(event);
          if (event.dataTransfer.types.includes('Files') && !event.defaultPrevented) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }
        }} onDrop={event => {
          if (!canvasFiles.drop(event, example ? edit : null)) handleCanvasDrop(event);
        }}
        onWheelCapture={handleCanvasWheelCapture}
        nodes={pageNodes} edges={presentation.edges} edgeTypes={CANVAS_EDGE_TYPES} onEdgesChange={example ? undefined : referenceGraph.onEdgesChange}
        deleteKeyCode={null}
        panActivationKeyCode={clipSession ? null : 'Space'}
        onPaneContextMenu={(event) => { clearPendingConnection(); setNodeMenu(null); nodeActions.onPaneContextMenu(event); }}
        onNodeContextMenu={(event, node) => { if (node.type === 'clipOutput') return event.preventDefault(); clearPendingConnection(); nodeActions.onContextMenu(event, node); }}
        onSelectionContextMenu={(event, selectedNodes) => { if (selectedNodes.some(n=>n.type==='clipOutput')) return event.preventDefault(); if (selectedNodes[0]) { clearPendingConnection(); nodeActions.onContextMenu(event, selectedNodes[0]); } }}
        onMoveStart={nodeActions.closeMenu}
        nodesConnectable={!example && activeTool !== 'hand'} onConnect={example ? edit : referenceGraph.onConnect} isValidConnection={referenceGraph.isValidConnection} nodeTypes={DISPLAY_NODE_TYPES} onInit={setFlowInstance}
        onNodesChange={handleNodesChange} onNodeClick={handleNodeClick}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onBeforeDelete={async ({ nodes: removedNodes, edges: removedEdges }) => { try { await textTasks.cancel(removedNodes.map((node) => node.id)); } catch (failure) { showGlobalToast(failure.message, "error"); return false; } cancelPendingClicks(); if (removedNodes.length || removedEdges.length) history.begin(); return true; }}
        onDelete={() => history.end()}
        onNodeDoubleClick={(event, node) => {
          if (node.type === 'canvasGroup') { nodeActions.onGroupDoubleClick(event, node); return; }
          if (activeTool !== 'hand' && ['image', 'video'].includes(node.type) && node.data.asset?.url
            && node.data.asset.asset_type !== 'audio' && event.target.closest('.canvas-node__frame')
            && !event.target.closest('button, input, textarea, .canvas-node__port')) {
            event.stopPropagation();
            cancelPendingClicks();
            const video = event.target.closest('.canvas-node__frame').querySelector('video');
            const playback = video ? { time: video.currentTime, muted: video.muted, volume: video.volume } : null;
            video?.pause();
            setMediaPreview({ asset: node.data.asset, nodeType: node.type, playback });
            return;
          }
          if (activeTool !== 'hand' && node.type !== 'canvasGroup' && !event.target.closest('button, input, textarea')) grouping.enterNode(node.id);
        }}
        onNodeDragStart={handleNodeDragStart} onNodeDragStop={handleNodeDragStop}
        onSelectionDragStart={() => { clearSnap(); history.begin(); }}
        onSelectionDragStop={() => { clearSnap(); history.end(); }}
        onDoubleClick={handlePaneDoubleClick} zoomOnDoubleClick={false} zoomOnPinch={true}
        panOnScroll={true} panOnScrollMode={PanOnScrollMode.Free} panOnScrollSpeed={0.5}
        nodesDraggable={!example && activeTool !== 'hand'}
        onPaneClick={() => {
          clearClipSelection();
          cancelPendingClicks();
          if (pendingConnection) { clearPendingConnection(); return; }
          setNodeMenu(null);
          setNodes((current) => setCanvasSelection(current, []));
        }}
        panOnDrag={activeTool === 'hand' ? true : [1]} selectionOnDrag={activeTool === 'select'}
        multiSelectionKeyCode={null} selectionKeyCode={null}
        onSelectionStart={() => { cancelPendingClicks(); setNodeMenu(null); setNodes((current) => setCanvasSelection(current, current.filter((node) => node.selected).map((node) => node.id))); }}
        proOptions={{ hideAttribution: true }} className="bg-[#121212]" data-canvas-tool={activeTool}>
        {/* 固定圆点的屏幕半径，间距和位置仍由 React Flow 随视口变化。 */}
        {fittingExample && <>
          <ExampleInitialView onFit={view => {
            setViewport(view);
            setViewportZoom(view.zoom);
            setFittedExample(canvasId);
          }} />
        </>}
        <CanvasGridBackground />
        {previewNodes && <ViewportPortal>
          <div className="pointer-events-none select-none" aria-hidden="true">
            {previewNodes.map(node => {
              if (node.hidden) return null;
              const { x, y } = node.position;
              const group = node.type === 'canvasGroup';
              const width = group ? node.style?.width ?? 320 : node.width;
              const height = group ? node.style?.height ?? 180 : node.height;
              const waiting = opening.sweepIds.has(node.id);
              const visible = waiting && x * viewport.zoom + viewport.x < window.innerWidth
                && y * viewport.zoom + viewport.y < window.innerHeight
                && (x + parseFloat(width)) * viewport.zoom + viewport.x > 0
                && (y + parseFloat(height)) * viewport.zoom + viewport.y > 0;
              if (group) return <div key={node.id} className="canvas-group"
                style={{ position: 'absolute', left: x, top: y, width, height, background: 'transparent', borderColor: 'transparent', '--canvas-group-border-width': `${1 / viewportZoom}px` }}>
                <div className="canvas-group canvas-group-morph__frame overflow-hidden">
                  {visible && <span className="canvas-opening-sheen" style={{ top: 0 }} />}
                </div>
                <div className="canvas-group__name" style={{ '--canvas-group-name-zoom': viewportZoom, '--canvas-group-name-inverse-zoom': 1 / viewportZoom }}>
                  <span>{node.data.label}</span>
                </div>
              </div>;
              return <div key={node.id} className="absolute overflow-hidden rounded-lg border border-white/10 p-3 text-sm text-white/60"
                style={{ left: x, top: y, width, height, background: '#202020', zIndex: 1 }}>
                {visible && <span className="canvas-opening-sheen" />}
                <div className="truncate">{node.data.label}</div>
                {node.type === 'text' && typeof node.data.content === 'string' && <div className="whitespace-pre-wrap break-words">{node.data.content.slice(0, 1000)}</div>}
              </div>;
            })}
          </div>
        </ViewportPortal>}
        <CanvasSelectionToolbar nodes={nodes} onAction={example ? edit : nodeActions.execute} />
        <CanvasSelectionInteraction enabled={activeTool !== 'hand'} setNodes={setNodes} cancelPendingClicks={cancelPendingClicks} onPreviewChange={handleNodesChange} />
        {showMiniMap && <CanvasMiniMap />}
      </CanvasFlow>
      </ClipContext.Provider>
      <CanvasSnapGuides guides={snapGuides} viewport={viewport} />
      {upstreamConnection && <svg className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true"><line x1={upstreamConnection.start?.x ?? upstreamConnection.end.x} y1={upstreamConnection.start?.y ?? upstreamConnection.end.y} x2={upstreamConnection.end.x} y2={upstreamConnection.end.y} stroke="var(--color-brand-main)" strokeWidth="2" /></svg>}
      {pendingConnection?.linePath && <svg className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden="true"><path d={pendingConnection.linePath} fill="none" stroke="var(--color-brand-main)" strokeWidth="2" /></svg>}
      {(nodeMenu || pendingConnection) && <div className="pointer-events-none absolute inset-0 z-30"><div className="pointer-events-auto absolute" style={{ left: (pendingConnection || nodeMenu).screen.left, top: (pendingConnection || nodeMenu).screen.top }}><CanvasNodeAddMenu
        onUpload={nodeMenu && !pendingConnection ? () => {
          setNodeMenu(null);
          openMenuUpload({ flowPosition: nodeMenu.flowPosition });
        } : undefined}
        onSelectAssets={nodeMenu && !pendingConnection ? () => {
          setNodeMenu(null);
          openMenuAssetPicker({ flowPosition: nodeMenu.flowPosition });
        } : undefined}
        items={pendingConnection ? pendingMenuItems : CANVAS_NODE_MENU_ITEMS} onAddNode={(type) => pendingConnection
        ? addNode(type, pendingConnection.flowPosition, pendingConnection)
        : addNode(type, nodeMenu.flowPosition)} /></div></div>}
    </div>
    <CanvasNodeNavigator nodes={nodes} open={nodeNavigatorOpen} onOpenChange={setNodeNavigatorOpen} onLocate={search.locate} />
    {loading && <div role="status" className={`pointer-events-none absolute left-1/2 z-10 -translate-x-1/2 text-[14px] text-text-hint ${previewNodes ? 'bottom-16' : 'top-1/2 -translate-y-1/2'}`}>正在加载画布...</div>}
    {!loading && error && <div className="absolute left-1/2 top-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-[14px] text-text-danger">{error}</div>}
    {!loading && !error && canvas && nodes.length === 0 && <main className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-[16px] pb-[20px]"><CanvasCenterPrompt /></main>}
    {notice && <UnsupportedAction onClose={() => setNotice(false)} />}
    <CanvasToolbar
      activeTool={activeTool}
      onToolChange={setActiveTool}
      showMiniMap={showMiniMap}
      snapEnabled={snapEnabled} onSnapChange={toggleSnap}
      onMiniMapChange={setShowMiniMap}
      onOpenHistory={() => { nodeActions.closeMenu(); setNodeMenu(null); setGenerationHistoryOpen(true); }}
      onAddNode={handleToolbarAddNode}
      onUpload={handleToolbarUpload}
      onSelectAssets={handleToolbarSelectAssets}

      onShare={canvasFiles.share}
      canUndo={history.canUndo}
      canRedo={history.canRedo}
      onUndo={() => { cancelPendingClicks(); history.undo(); }}
      onRedo={() => { cancelPendingClicks(); history.redo(); }}
      onOpenAssetPicker={() => { setAssetTarget(null); setAssetPickerOpen(true); }}
    />
    {search.open && <CanvasSearchModal nodes={nodes} onClose={search.close} onSelect={search.select} />}
    <CanvasGenerationHistory open={generationHistoryOpen} canvasId={canvasId} targetCanvasId={canvasId}
      canvases={filterCanvasGenerationSources(canvasList.items, canvasId, canvas?.project_id)}
      onClose={() => setGenerationHistoryOpen(false)} onAddToCanvas={addHistoryAssetToCanvas} />
    <input ref={menuUploadInputRef} type="file" hidden multiple accept={getCanvasMediaAccept('all')} onChange={(event) => {
      const files = [...(event.target.files || [])];
      event.target.value = '';
      const target = menuUploadTargetRef.current;
      menuUploadTargetRef.current = null;
      if (files.length && target?.session === saveSessionRef.current) uploadFiles(files, { flowPosition: target.flowPosition, parentId: target.parentId });
    }} />
    <AssetPickerModal
      open={assetPickerOpen}
      onClose={() => { setAssetPickerOpen(false); setAssetTarget(null); }}
      onConfirm={(assets) => importAssets(assets, assetTarget)}
      validateSelection={assetTarget?.purpose === 'reference' ? (assets) => {
        const result = planCanvasReferenceBatch(history.getSnapshot().nodes, assetTarget.nodeId, assets, assetTarget.mode);
        if (!result.allowed) showGlobalToast('warning', result.message);
        return result.allowed;
      } : undefined}
      accept={assetTarget?.purpose === 'replace' ? assetTarget.nodeType : assetTarget?.nodeType === 'video' ? 'all' : assetTarget?.nodeType || 'all'}
      selectionMode={assetTarget?.purpose === 'replace' ? 'single' : 'multiple'}
      strictAssetType={assetTarget?.purpose === 'replace'}
      assetFilter={assetTarget?.purpose === 'replace' ? (asset) => String(asset?.asset_type || asset?.assetType || asset?.type || '').toLowerCase().split('/')[0] === assetTarget.nodeType
        : assetTarget?.nodeType ? (asset) => Boolean(toCanvasAsset(asset, assetTarget.nodeType)) : undefined}
      includeSeedanceLibrary
    />
    <ProfileModal open={profileOpen} currentUser={currentUser} onClose={() => setProfileOpen(false)} onLogout={() => leaveCanvas(handleLogout)} onProfileUpdated={(updated) => setCurrentUser((previous) => ({ ...previous, ...updated }))} />
    {mediaPreview && <CanvasMediaPreview refresh={example ? undefined : refreshMediaSource} asset={mediaPreview.asset} nodeType={mediaPreview.nodeType} playback={mediaPreview.playback} onClose={() => setMediaPreview(null)} />}
    {textEditor.session && <CanvasTextEditor key={textEditor.session.id} {...textEditor.session} onCancel={textEditor.close} onSave={textEditor.save} />}
    <CanvasNodeActionOverlays menu={nodeActions.menu} dialog={nodeActions.dialog} nodes={nodes}
      canUndo={history.canUndo} canRedo={history.canRedo} onAddNode={addNode} canPaste={nodeActions.clipboard.length > 0} onAction={example ? edit : nodeActions.execute} onCloseMenu={nodeActions.closeMenu}
      onUpload={openMenuUpload} onSelectAssets={openMenuAssetPicker}
      onCloseDialog={nodeActions.closeDialog} onNameChange={nodeActions.setName} onConfirm={nodeActions.confirm} />
  </div>;
}
