import { useEffect, useState } from 'react';
import { assetManagementApi as defaultAssetManagementApi } from '../../api/assetManagement';
import { getErrorMessage } from '../../api/error';
import { FolderDestinationDialog } from './CanvasLibraryDialogs';
import { readLibrarySubtrees } from '../../utils/libraryDestinationRules';

const ROOT = { id: null, name: '我的资产' };

export default function AssetFolderPickerDialog({ title, busy, excludedIds = [], api = defaultAssetManagementApi, onCancel, onConfirm }) {
  const [path, setPath] = useState([ROOT]);
  const [page, setPage] = useState({ items: [], next_cursor: null });
  const [loading, setLoading] = useState(true);
  const [moreLoading, setMoreLoading] = useState(false);
  const [error, setError] = useState('');
  const [retryVersion, setRetryVersion] = useState(0);
  const [rules, setRules] = useState(null);
  const [rulesError, setRulesError] = useState('');
  const excludedKey = JSON.stringify(excludedIds);
  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 输入目录变化后立即禁用旧目标规则，防止误确认。
    setRules(null); setRulesError('');
    readLibrarySubtrees(api, JSON.parse(excludedKey)).then((value) => { if (active) setRules(value); }).catch((failure) => { if (active) setRulesError(getErrorMessage(failure, '目录限制读取失败')); });
    return () => { active = false; };
  }, [api, excludedKey, retryVersion]);
  const current = path.at(-1);

  useEffect(() => {
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 目标目录变化后立即进入新的加载状态，避免误选旧目录。
    setLoading(true); setError(''); setPage({ items: [], next_cursor: null });
    api.library.nodes({ folderId: current.id, limit: 100 }).then((result) => {
      if (!active) return;
      const items = (result?.items || [])
        .filter((item) => item.node_type === 'folder')
        .map((item) => ({ ...item, type: 'folder' }));
      setPage({ items, next_cursor: result?.next_cursor ?? null });
    }).catch((requestError) => active && setError(getErrorMessage(requestError, '目录加载失败')))
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [api, current.id, retryVersion]);

  async function loadMore() {
    if (!page.next_cursor || moreLoading || loading) return;
    setMoreLoading(true);
    setError('');
    try {
      const result = await api.library.nodes({ folderId: current.id, limit: 100, cursor: page.next_cursor });
      const next = (result?.items || [])
        .filter((item) => item.node_type === 'folder')
        .map((item) => ({ ...item, type: 'folder' }));
      setPage((old) => ({
        items: [...new Map([...old.items, ...next].map((item) => [item.id, item])).values()],
        next_cursor: result?.next_cursor ?? null,
      }));
    } catch (requestError) {
      setError(getErrorMessage(requestError, '目录加载失败'));
    } finally {
      setMoreLoading(false);
    }
  }

  return (
    <FolderDestinationDialog
      title={title}
      root={ROOT}
      path={path}
      page={page}
      loading={loading || moreLoading || !rules}
      error={error || rulesError}
      busy={busy}
      forbiddenIds={rules?.forbidden || new Set(excludedIds)}
      getDisabledReason={(folder) => {
        if (rules?.forbidden.has(folder.id)) return '不能选择自身或其子目录';
        const depth = folder.id === null ? 1 : path.some((entry) => entry.id === folder.id) ? path.findIndex((entry) => entry.id === folder.id) + 1 : path.length + 1;
        return depth + (rules?.height || 0) > 10 ? '目标将导致目录超过 10 层' : '';
      }}
      onClose={onCancel}
      onConfirm={onConfirm}
      onRoot={() => setPath([ROOT])}
      onBack={() => setPath((old) => old.length > 1 ? old.slice(0, -1) : old)}
      onEnter={(folder) => setPath((old) => [...old, folder])}
      onRetry={() => setRetryVersion((value) => value + 1)}
      onMore={loadMore}
      targetLabel="保存位置"
      emptyText="此位置没有子文件夹"
    />
  );
}
