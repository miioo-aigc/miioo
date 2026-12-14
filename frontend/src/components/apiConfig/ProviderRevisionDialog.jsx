import { useEffect, useRef, useState } from 'react';
import { apiGetProvider } from '../../api/config.js';
import ConfirmDialog from '../ConfirmDialog';

export default function ProviderRevisionDialog({ conflict, onConfirm, onCancel }) {
  const [provider, setProvider] = useState(conflict.currentProvider);
  const [readError, setReadError] = useState(conflict.providerReadError?.message);
  const [loading, setLoading] = useState(false);
  const request = useRef(null);
  const verified = provider !== undefined;

  useEffect(() => () => request.current?.abort(), []);

  const retryRead = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setLoading(true);
    try {
      setProvider(await apiGetProvider({ signal: controller.signal }));
      setReadError(undefined);
    } catch (error) {
      if (error.name !== 'AbortError' && error.status !== 401) setReadError(error.message);
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  };

  return (
    <ConfirmDialog
      title="OneLinkAI 配置已更新"
      zIndex={160}
      confirmText={verified ? '已核对，继续编辑' : '重新读取'}
      cancelText="取消本次修改"
      onConfirm={verified ? () => onConfirm(provider) : retryRead}
      onCancel={() => onCancel(provider)}
      busy={loading}
      manageFocus
    >
      <p className="m-0">其他操作更新了配置。请核对当前配置，再决定是否提交修改。</p>
      {readError && <p role="status" className="m-0">{readError}</p>}
      {verified && (provider === null ? <p className="m-0">当前还没有 OneLinkAI 配置。</p> : (
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-[16px]">
          <dt>当前版本</dt><dd className="m-0">{provider.revision}</dd>
          <dt>API Key</dt><dd className="m-0">{provider.hasKey ? provider.masked : '未设置'}</dd>
          <dt>服务状态</dt><dd className="m-0">{provider.enabled ? '已启用' : '已停用'}</dd>
          <dt>图片水印</dt><dd className="m-0">{provider.defaultImageWatermark ? '开启' : '关闭'}</dd>
          <dt>视频水印</dt><dd className="m-0">{provider.defaultVideoWatermark ? '开启' : '关闭'}</dd>
        </dl>
      ))}
    </ConfirmDialog>
  );
}
