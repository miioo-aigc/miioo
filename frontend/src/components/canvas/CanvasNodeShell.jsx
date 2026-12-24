/**
 * @file CanvasNodeShell.jsx
 * @structure-index
 * CanvasNodeShell L43：节点标题、卡片、端口、顶部工具栏和创作面板组合；模型加载及卸载保护。2026-10-10 能力加载完成后再回填连线校验能力。
 * 2026-10-10：标题接收视口缩放保持固定尺寸；工具栏与输入框共用激活条件及显隐动画。
 * 2026-10-10：激活节点显示固定屏幕尺寸的顶部工具栏；下方创作面板按视口缩放反向补偿。
 * 2026-10-09：图片与视频主体采用等面积尺寸，最长边限制为480px。
 * 2026-10-09：生成态使用 Paper Shaders 动态背景及循环进度文字；保留布局、端口及发送保护。
 * 2026-09-29：端口默认隐藏，卡片悬停显示，端口悬停放大，拖拽连线期间保持激活并置于媒体内容上层；合法目标卡片显示接收描边。
 * 2026-09-28：常驻外壳保留高级音频草稿，收起编辑器不清空音色或效果器。
 * 2026-09-28：透传参考图来源、模式、文件及移除动作，保持媒体参数生命周期。
 * 2026-09-28：媒体本地文件入口常驻外壳，预览出现后隐藏而不卸载，保证临时地址有效。
 * 2026-09-28：媒体参数由外壳持有，创作框收起不丢失；仅当前节点生命周期内保留。
 * 2026-09-28：复用 chat 模型接口，透传文本生成状态、失败反馈及模型草稿。
 * 2026-10-08：透传连线目标合法性，显示蓝色或红色描边。
 * 2026-10-08：手动接线成功后沿卡片边界播放一次双路流光。

 * 2026-10-23：模型目录仅采用服务器可用项，失败/空目录暂停提交并保留草稿。
 * 2026-11-06：接入统一结果入口；生成态隐藏旧内容、锁定工具栏，提交态锁定节点交互。
 * 2026-11-06：结果入口定位基准改为卡片主体，固定在卡片内部右上角。
 * 2026-11-09：移除节点卡片下方的模型读取状态行；模型加载与失败反馈改由创作面板内的模型下拉呈现。
 * 2026-11-10：「上游已更新」标识移出卡片内结果入口，改由标题行右上角承载，随标题反向缩放。
 * 2026-11-12：二次编辑任务复用生成动画，关闭弹窗不清除任务展示。
 * 当前定义定位：CanvasNodeShell L43；2026-11-12：激活描边按缩放补偿为屏幕 2px。
 */
import Button from "../ui/Button";
import { useEffect, useState } from 'react';
import { useAvailableModels } from '../../hooks/useAvailableModels';
import { getCanvasTextModels } from './CanvasTextModels';
import { useCanvasMediaControls } from './UseCanvasMediaControls';
import CanvasCreationPanel from './CanvasCreationPanel';
import CanvasCreationPresence from './CanvasCreationPresence';
import CanvasNodeHeader from './CanvasNodeHeader';
import CanvasNodePorts from './CanvasNodePorts';
import CanvasLocalUpload from './CanvasLocalUpload';
import CanvasGenerationLoading, { CanvasGenerationFallback } from './CanvasGenerationLoading';
import CanvasNodeConnectionPulse from './CanvasConnectionPulse';
import CanvasEffectBoundary from './CanvasEffectBoundary';
import CanvasNodeToolbar from './CanvasNodeToolbar';
import CanvasNodeResultControls from './CanvasNodeResultControls';
import './canvas-nodes.css';
import { useCanvasMediaSize } from './UseCanvasMediaSize';

export default function CanvasNodeShell({ nodeType, title, selected = false, data, children, onPromptChange, onAddReference, onGenerate }) {
  const textDirectory = useAvailableModels('chat', nodeType === 'text' && !data?.onGuestLogin);
  const modelState = { options: getCanvasTextModels(textDirectory.models), loading: textDirectory.loading, error: textDirectory.error };
  const [audioDraft, setAudioDraft] = useState({});
  const [promptExpanded, setPromptExpanded] = useState(false);
  const mediaSize = useCanvasMediaSize(['image', 'video'].includes(nodeType) ? data?.asset : null);
  const mediaControls = useCanvasMediaControls(nodeType, data?.model, (value) => data?.onModelChange?.(data?.nodeId, value), (value) => data?.onGenerationModeChange?.(data?.nodeId, value), !data?.onGuestLogin);
  const {
    nodeId,
    onImageReferenceLimitChange,
    videoCapabilities,
    onVideoCapabilitiesChange,
    generationMode,
    onGenerationModeChange
  } = data || {};
  const submissionLocked = Boolean(data?.submissionLocked);
  const generating = Boolean(data?.generating || data?.canvasEditOperation);
  useEffect(() => {
    if (!mediaControls.loading && nodeType === 'image' && Number.isInteger(mediaControls.imageReferenceLimit)) {
      onImageReferenceLimitChange?.(nodeId, mediaControls.imageReferenceLimit);
    }
  }, [mediaControls.imageReferenceLimit, mediaControls.loading, nodeId, nodeType, onImageReferenceLimitChange]);
  useEffect(() => {
    if (mediaControls.loading || nodeType !== 'video' || !mediaControls.videoCapabilities) return;
    // 生成期间节点被锁定，暂停能力回填；任务结束后再同步，避免无效发布形成更新循环。
    if (generating || submissionLocked) return;
    if (videoCapabilities !== mediaControls.videoCapabilities) {
      onVideoCapabilitiesChange?.(nodeId, mediaControls.videoCapabilities);
    }
    if (!generationMode && mediaControls.refMode) onGenerationModeChange?.(nodeId, mediaControls.refMode);
  }, [generationMode, generating, mediaControls.refMode, mediaControls.videoCapabilities, mediaControls.loading, nodeId, nodeType, onGenerationModeChange, onVideoCapabilitiesChange, submissionLocked, videoCapabilities]);
  const creationOpen = Boolean(selected && data?.creationPanelOpen);
  const generationKey = data?.canvasEditOperation || data?.generationRequestId;
  const guardSubmission = event => {
    if (!submissionLocked || event.target?.closest?.('[data-text-cancel]')) return;
    event.preventDefault();
    event.stopPropagation();
  };
  return <div className={`canvas-node ${selected ? 'canvas-node--selected' : ''}`} inert={submissionLocked && !data?.onCancelText} onPointerDownCapture={guardSubmission} onClickCapture={guardSubmission} onDoubleClickCapture={guardSubmission} onKeyDownCapture={guardSubmission} data-node-type={nodeType} data-media-sized={Boolean(mediaSize)} style={{ ...(nodeType === 'text' ? { '--canvas-text-width': (data?.textWidth || 240) + 'px', '--canvas-text-height': (data?.textHeight || 240) + 'px' } : {}), '--canvas-node-outline-width': (2 / (data?.viewportZoom || 1)) + 'px', '--canvas-node-outline-offset': (-1 / (data?.viewportZoom || 1)) + 'px', ...(mediaSize ? { '--canvas-media-width': `${mediaSize.width}px`, '--canvas-media-height': `${mediaSize.height}px` } : {}) }}>
    <div className="canvas-node__toolbar-scale" inert={!creationOpen || data?.resizeHidden} style={{ visibility: data?.resizeHidden ? 'hidden' : undefined, '--canvas-inverse-zoom': 1 / (data?.viewportZoom || 1) }}><CanvasCreationPresence open={creationOpen} className="canvas-node__toolbar-presence"><fieldset className="canvas-node__interaction-guard" disabled={Boolean(generating || submissionLocked)} inert={Boolean(generating || submissionLocked)}><CanvasNodeToolbar nodeType={nodeType} content={data?.content} asset={data?.asset} onAction={data?.onToolbarAction} onMore={data?.onMore} moreOpen={data?.moreOpen} onPreview={data?.onPreview} /></fieldset></CanvasCreationPresence></div>
    <CanvasNodeHeader nodeType={nodeType} title={title} zoom={data?.viewportZoom || 1} onRename={data?.onRename} onStart={data?.onRenameStart} selectOnClick upstreamUpdated={Boolean(data?.upstreamUpdated)} upstreamUpdateKey={data?.upstreamUpdateKey} />
    <div className="canvas-node__frame" aria-busy={generating} data-state={data?.editing ? 'editing' : 'default'} data-connection-target={data?.connectionTarget ? 'true' : 'false'} data-connection-target-status={data?.connectionTargetStatus || ''}>
      <CanvasNodePorts ports={data?.ports} connectingType={data?.connectingType} nodeActive={Boolean(selected || data?.editing || generating)} onUpstreamConnectStart={(event) => data?.onUpstreamConnectStart?.(data?.nodeId, event)} />
      {data?.connectionPulses?.length > 0 && <CanvasEffectBoundary fallback={null}>
        <CanvasNodeConnectionPulse pulses={data.connectionPulses} onMeasure={data.onPulseMeasure} />
      </CanvasEffectBoundary>}
      {nodeType !== 'text' && <div className="canvas-node__local-upload-slot" inert={Boolean(generating || submissionLocked)} hidden={Boolean(generating || data?.asset?.url || data?.transcript)}>
        <CanvasLocalUpload nodeType={nodeType} onAssetChange={(asset) => data?.onAssetChange?.(data.nodeId, asset)} />
      </div>}
      <div className="canvas-node__result-body" aria-hidden={generating} inert={Boolean(generating || submissionLocked)}>{children}</div>
      {generating && <CanvasEffectBoundary fallback={<CanvasGenerationFallback message={data.generationMessage} />}>
        <CanvasGenerationLoading key={generationKey} message={!data?.canvasEditOperation && data.generationMessageRequestId === data.generationRequestId ? data.generationMessage : undefined} />
      </CanvasEffectBoundary>}
      {generating && data?.onCancelText && <div data-text-cancel className="nodrag nopan" style={{ position: "absolute", bottom: 16, left: 0, right: 0, zIndex: 20, textAlign: "center" }}><Button variant="secondary" size="small" onClick={(event) => { event.stopPropagation(); data.onCancelText(); }}>取消生成</Button></div>}
      <CanvasNodeResultControls data={data} title={title} nodeType={nodeType} />
    </div>
    <CanvasCreationPresence open={creationOpen || promptExpanded}><div className="canvas-creation-scale" style={{ visibility: data?.resizeHidden ? 'hidden' : undefined, '--canvas-inverse-zoom': 1 / (data?.viewportZoom || 1) }}><CanvasCreationPanel
      expanded={promptExpanded} onExpandedChange={setPromptExpanded}
      key={data?.promptImportVersion || 0}
      onGuestLogin={data?.onGuestLogin}
      previewData={data?.onGuestLogin ? data : undefined}
      nodeId={data?.nodeId}
      nodeType={nodeType}
      prompt={data?.prompt}
      promptSnapshot={data?.promptSnapshot}
      references={data?.references}
      imageReferenceLimit={data?.imageReferenceLimit}
      model={data?.model}
      modelState={modelState}
      generating={generating}
      generationError={data?.generationError}
      generationBlockedReason={data?.liveMaterialGenerationReason}
      mediaControls={{ ...mediaControls, imageReferenceLimit: data?.imageReferenceLimit }}
      audioDraft={audioDraft.importVersion === (data?.promptImportVersion || 0) ? audioDraft : { ...audioDraft, snapshot: undefined }}
      onAudioDraftChange={(update) => setAudioDraft((current) => ({ ...(typeof update === 'function' ? update(current) : update), importVersion: data?.promptImportVersion || 0 }))}
      onModelChange={(value) => data?.onModelChange?.(data?.nodeId, value)}
      onPromptChange={(value, snapshot) => onPromptChange?.(data?.nodeId, value, snapshot)}
      onAddReference={(source, mode, file) => onAddReference?.(data?.nodeId, source, mode, file)}
      onRemoveReference={(sourceId) => data?.onRemoveReference?.(data?.nodeId, sourceId)}
      onGenerate={(payload) => onGenerate?.(payload)}
    /></div></CanvasCreationPresence>
  </div>;
}
