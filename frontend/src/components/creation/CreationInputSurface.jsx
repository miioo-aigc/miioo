/**
 * 创作输入区的视觉组合层。
 *
 * 该组件只负责业务子组件接线；公共布局和悬浮反馈由 ComposerSurface 提供；素材状态、参数状态、
 * 生成参数组装、生成请求和失败恢复仍由 InputCard 持有并通过显式配置传入。
 * 2026-11-27 展开配音采用两行工具栏，折叠不更改生成参数。
 * 2026-12-01 配音空输入光标保持在音色控件之后，更多参数使用单箭头。
 */

import { ComposerSurface } from '../ui';
import CreationPromptEditor from './CreationPromptEditor';
import CreationUploadArea, { UploadPlaceholder } from './CreationUploadArea';
import CreationParamsControls from './CreationParamsControls';
import CreationSendButton from './CreationSendButton';
import CreationInputOverlays from './CreationInputOverlays';
import { DubbingVoiceFileCard } from './CreationDubbingVoiceModal';
import { GenTypeSelector } from './CreationGenTypeSelector';
import { ModelSelector } from './CreationModelSelector';
import { ParamsSelector } from './CreationImageParamsSelector';
import { RefModeSelector } from './CreationRefModeSelector';
import { VideoParamsSelector } from './CreationVideoParamsSelector';
import CreationDubbingAdvancedToolbar from './CreationDubbingAdvancedToolbar';
import { DubbingAdjust } from './CreationDubbingAdjust';
import { Button } from '../ui';
import { useState } from 'react';
import paramsChevron from '../../assets/dubbing-params-chevron.svg';

function CreationInputSurface({ width = '800px', disabled = false, promptDisabled = disabled, focused = false, upload, prompt, controls, send, overlays }) {
  const usesAdvancedDubbingLayout = upload.genType === 'dubbing' && prompt.dubbingAdvancedEnabled;

  return (
    <>
      <ComposerSurface
        width={width}
        focused={focused}
        disabled={disabled}
        dimmed={disabled && !usesAdvancedDubbingLayout}
        stretch
        toolbar={(
          <>
            <CreationParamsControls
              {...controls}
              onDubbingDocumentSelect={prompt.onDocumentSelect}
              disabled={disabled}
              GenTypeSelector={GenTypeSelector}
              ModelSelector={ModelSelector}
              DubbingAdjust={CreationDubbingParams}
              ParamsSelector={ParamsSelector}
              RefModeSelector={RefModeSelector}
              VideoParamsSelector={VideoParamsSelector}
            />
            <CreationSendButton {...send} />
          </>
        )}
      >
            {!usesAdvancedDubbingLayout && (
              <CreationUploadArea
                genType={upload.genType}
                refMode={upload.refMode}
                firstFrameFile={upload.firstFrameFile}
                lastFrameFile={upload.lastFrameFile}
                onFirstChange={upload.onFirstChange}
                onLastChange={upload.onLastChange}
                onSwap={upload.onSwap}
                onFirstAssetPick={upload.onFirstAssetPick}
                onLastAssetPick={upload.onLastAssetPick}
                uploadProps={{
                  onFileSelect: upload.onFileSelect,
                  onAssetPick: upload.onAssetPick,
                  allowedExts: upload.allowedExts,
                  acceptAttr: upload.acceptAttr,
                }}
                renderVoiceControl={() => upload.voiceId ? (
                  <DubbingVoiceFileCard
                    voiceName={upload.voiceName}
                    onRemove={upload.onVoiceRemove}
                    onOpenModal={upload.onOpenVoiceModal}
                  />
                ) : (
                  <UploadPlaceholder
                    onDirectClick={upload.onOpenVoiceModal}
                    tooltip="选择音色"
                    allowedExts={upload.allowedExts}
                    acceptAttr={upload.acceptAttr}
                    disabled={disabled}
                  />
                )}
                disabled={disabled}
              />
            )}
            <CreationPromptEditor
              {...prompt}
              lineHeight={upload.genType === 'dubbing' ? '22px' : ['image', 'video'].includes(upload.genType) ? '20px' : undefined}
              placeholderText={upload.genType === 'dubbing' ? '请输入要生成的文本内容' : undefined}
              disabled={promptDisabled}
              voiceControl={usesAdvancedDubbingLayout ? {
                voiceId: upload.voiceId,
                voiceName: upload.voiceName,
                onRemove: upload.onVoiceRemove,
                onOpen: upload.onOpenVoiceModal,
                allowedExts: upload.allowedExts,
                acceptAttr: upload.acceptAttr,
                selectionButton: true,
                emptyCaretAfterControl: true,
              } : null}
            />
      </ComposerSurface>
      <CreationInputOverlays {...overlays} />
    </>
  );
}

export default CreationInputSurface;

// 只改变参数可见性，编辑器及生成参数不会随折叠卸载或重置。
export function CreationDubbingParams({ speed, pitch, volume, onSpeedChange, onPitchChange, onVolumeChange, paramsExpanded, onParamsExpandedChange, promptCharacterCount, effects, effectsMenuControl, onEffectToneChange, onEffectToggle, disabled, hideToggle = false, hideCharacterCount = false }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <>
      {paramsExpanded && <>
        <DubbingAdjust speed={speed} pitch={pitch} volume={volume} onSpeedChange={onSpeedChange} onPitchChange={onPitchChange} onVolumeChange={onVolumeChange} showAdvanced={false} disabled={disabled} />
        <CreationDubbingAdvancedToolbar section="effects" effects={effects} effectsMenuControl={effectsMenuControl} onEffectToneChange={onEffectToneChange} onEffectToggle={onEffectToggle} disabled={disabled} />
      </>}
      {!hideToggle && <Button
        variant="secondary"
        className="!shadow-none"
        style={{
          height: '32px', paddingLeft: '12px', paddingRight: '6px', borderRadius: '8px',
          cursor: disabled ? 'not-allowed' : 'pointer',
          background: hovered && !disabled ? '#222222' : '#1D1E1E',
          border: '1px solid #FFFFFF14',
          outline: focused ? '1px solid #2DC3E180' : '1px solid #00000080',
          transition: 'background 0.2s, border-color 0.2s, outline 0.2s',
          opacity: disabled ? 0.45 : 1,
        }}
        contentClassName="!gap-[8px] !text-[12px] !leading-[16px] !text-[#FFFFFFCC]"
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        onPointerDown={() => setFocused(false)}
        onFocus={(event) => setFocused(event.currentTarget.matches(':focus-visible'))}
        onBlur={() => setFocused(false)}
        disabled={disabled}
        aria-expanded={paramsExpanded}
        onClick={() => onParamsExpandedChange?.(!paramsExpanded)}
      >
        {paramsExpanded ? '折叠' : '更多参数'}
        <img src={paramsChevron} alt="" width={16} height={16} style={{ flexShrink: 0, transform: paramsExpanded ? 'scaleY(-1)' : undefined, transition: 'transform 0.2s' }} />
      </Button>}
      {paramsExpanded && !hideCharacterCount && (
        <>
          <span style={{ alignSelf: 'center', fontFamily: 'var(--composer-font)', fontSize: '12px', lineHeight: '16px', color: 'var(--color-text-secondary)', whiteSpace: 'nowrap' }}>字数：{promptCharacterCount}/3000</span>
        </>
      )}
    </>
  );
}
