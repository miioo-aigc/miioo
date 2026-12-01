import { useCallback, useEffect, useState } from 'react';
import Button from '../ui/Button';
import { assetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { publishAssetChange, subscribeAssetChanges } from '../../utils/assetManagementEvents';

const SECTIONS = [['storyboards', '分镜'], ['audio', '音频'], ['exports', '成片']];
const mediaUrl = (item) => item.media?.preview_url || item.media?.original_url || item.preview_url || item.original_url || item.url;
const reference = (item, section) => ({ resource_type: item.resource_type || (section === 'exports' ? 'project_export' : section === 'audio' ? 'project_audio' : 'project_storyboard_media'), resource_id: item.resource_id || item.media_id || item.export_id || item.id });

export default function ProjectAssetOverview({ projectId, onNavigate, showToast }) {
  const [data, setData] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState('');

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true); setError('');
    try { setData(await assetManagementApi.projects.assetOverview(projectId) || {}); }
    catch (requestError) { setError(getErrorMessage(requestError, '项目资产概况加载失败')); }
    finally { setLoading(false); }
  }, [projectId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 项目身份变化时立即读取该项目的资产概况。
    load();
  }, [load]);
  useEffect(() => subscribeAssetChanges(({ domain }) => { if (domain === 'focus') load(); }), [load]);

  async function save(item, section) {
    const key = `${section}:${item.id || item.media_id || item.export_id}`;
    setSaving(key);
    try {
      await assetManagementApi.library.save([reference(item, section)]);
      publishAssetChange('library'); showToast?.('已保存到我的资产', 'success');
    } catch (requestError) { showToast?.(getErrorMessage(requestError, '保存失败'), 'error'); }
    finally { setSaving(''); }
  }

  async function download(item, section) {
    try {
      const result = await assetManagementApi.downloads.resolve(reference(item, section));
      const url = result?.download_url || result?.url;
      if (!url) throw new Error('服务端未返回下载地址');
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = item.name || item.version_name || ''; anchor.click();
    } catch (requestError) { showToast?.(getErrorMessage(requestError, '下载失败'), 'error'); }
  }

  if (loading) return <div className="w-full rounded-xl border border-white/10 p-6 text-sm text-white/50">正在加载项目素材…</div>;
  if (error) return <div className="flex w-full items-center justify-between rounded-xl border border-red-300/20 p-4 text-sm text-red-200"><span>{error}</span><Button variant="link" onClick={load}>重试</Button></div>;
  return <div className="w-full space-y-4">{SECTIONS.map(([section, label]) => {
    const items = data[section]?.items || data[section] || [];
    return <section key={section} className="rounded-xl border border-white/10 bg-white/[0.02] p-4"><div className="mb-3 flex items-center justify-between"><h3 className="text-sm font-medium">{label}</h3><span className="text-xs text-white/35">{items.length} 项</span></div>{!items.length ? <div className="py-5 text-center text-sm text-white/35">暂无{label}</div> : <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">{items.map((item) => {
      const url = mediaUrl(item); const key = `${section}:${item.id || item.media_id || item.export_id}`;
      return <article key={key} className="overflow-hidden rounded-lg bg-black/20"><div className="flex h-24 items-center justify-center bg-black/25">{url && (item.media_type === 'video' || section === 'exports') ? <video className="h-full w-full object-cover" src={url} muted preload="metadata" /> : url && item.media_type === 'audio' ? <audio className="w-[90%]" src={url} controls preload="none" /> : url ? <img className="h-full w-full object-cover" src={url} alt="" /> : <span className="text-xs text-white/35">暂无预览</span>}</div><div className="space-y-2 p-3"><div className="truncate text-sm">{item.name || item.version_name || item.storyboard_name || '未命名'}</div><div className="flex flex-wrap gap-2"><Button variant="link" onClick={() => download(item, section)}>下载</Button><Button variant="link" disabled={saving === key} onClick={() => save(item, section)}>保存</Button>{item.navigate_target && <Button variant="link" onClick={() => onNavigate?.(item.navigate_target)}>前往位置</Button>}</div></div></article>;
    })}</div>}</section>;
  })}</div>;
}
