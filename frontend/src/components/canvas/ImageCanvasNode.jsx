import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { imageResolver } from './CanvasPreviewRefresh';
import { useStore } from '@xyflow/react';
import { ReducedCanvasEffects } from './CanvasEffectsContext';
import { enqueueRecovery } from './CanvasRecoveryQueue';
import AsyncImagePreview from '../AsyncImagePreview';
import CanvasNodeShell from './CanvasNodeShell';
import { getCanvasImagePreview, getCanvasOriginalImage } from './CanvasMediaSources';
import FileUploadButton from '../ui/FileUploadButton';
import { downloadCanvasMedia } from './CanvasMediaDownload';

const overview = state => state.transform[2] < 0.5;

function NodeImage({ asset, selected, refresh }) {
  const resolveSrc = useMemo(() => imageResolver(asset, refresh), [asset, refresh]);
  const slot = useRef(null);
  const compact = useStore(overview);
  const overloaded = useContext(ReducedCanvasEffects);
  const [mounted, setMounted] = useState(false);
  // 只延迟首次挂载。缩放、降级和恢复均不切换已挂载图片的地址。
  useEffect(() => {
    if (mounted || selected) return;
    let cancel;
    let active = true;
    const update = visible => {
      if (!active) return;
      if (!visible) {
        cancel?.();
        cancel = undefined;
      } else if (!cancel) {
        cancel = enqueueRecovery(() => { if (active) setMounted(true); });
      }
    };
    const observer = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(entries => update(entries.at(-1)?.isIntersecting), {
        rootMargin: compact || overloaded ? '0px' : '240px',
      }) : null;
    if (observer) observer.observe(slot.current);
    else update(true);
    return () => { active = false; observer?.disconnect(); cancel?.(); };
  }, [compact, overloaded, selected, mounted]);
  if (selected && !mounted) setMounted(true);
  if (!mounted) return <div ref={slot} style={{ width: '100%', height: '100%' }} />;
  return <AsyncImagePreview plain resolveSrc={resolveSrc} recoverOnce={!!resolveSrc} imageClassName="canvas-node__media" src={getCanvasImagePreview(asset)} fallbackSrc={getCanvasOriginalImage(asset)} imageStyle={{ objectFit: 'contain' }} alt={asset.name || '画布图片'} />;
}

export default function ImageCanvasNode({ id, data, selected }) {
  const asset = data?.asset;
  const handleToolbarAction = (action) => {
    if (!asset?.url) return;
    if (action === 'download') {
      void downloadCanvasMedia(data.downloadCanvasId, asset, asset.name || `${data?.label || '图片'}.png`);
      return;
    }
    data?.onImageEdit?.(id, action);
  };
  return <CanvasNodeShell nodeType="image" title={data?.label || '图片'} selected={selected} data={{ ...data, nodeId: id, onToolbarAction: handleToolbarAction, onPreview: data?.onPreview }} onPromptChange={data?.onPromptChange} onAddReference={data?.onAddReference} onGenerate={data?.onGenerate}>
    {asset?.url ? <NodeImage refresh={data.refreshMediaSource} key={JSON.stringify([asset.asset_id, asset.url, getCanvasImagePreview(asset), getCanvasOriginalImage(asset)])} asset={asset} selected={selected} /> : <div className="canvas-node__empty-state">{asset?.liveMaterialAssetId ? <span>真人素材暂不可预览，节点与引用已保留</span> : <FileUploadButton className="nodrag nopan" onClick={() => data?.onSelectAsset?.(id, 'image')}>从资产中选择</FileUploadButton>}</div>}
  </CanvasNodeShell>;
}
