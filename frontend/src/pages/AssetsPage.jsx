import { AssetTabActivity } from '../components/assets/AssetTabActivity';
/**
 * @file AssetsPage.jsx
 * @structure-index
 *
 * 页面入口只负责模块切换和业务面板组合；项目资产、创作资产、卡片和详情组合
 * 分别由 src/components/assets/ 目录承载，页面不持有资产 API 或卡片细节。
 *
 * ─── 主页面入口 ────────────────────────────────────
 *   AssetsPage：模块切换（生成历史 / 我的资产 / Seedance 认证素材库 / 回收站）与页面外框
 *   GenerationHistoryPanel：全局生成历史、选择与安全删除
 *   PersonalLibraryPanel：个人目录、搜索、上传与文件动作
 *   SeedanceAssetLibraryPanel：Seedance2.0素材库子 Tab 和文件夹组合
 *   RecycleBinPanel：历史、文件和文件夹回收批次
 *
 * ─── 页面级边界 ───────────────────────────────────
 *   页面入口不直接调用资产 API；业务面板继续持有各自 API、Store、副作用和回调。
 *   新资产入口按稳定身份和新契约工作，不复用旧资产删除副作用。
 *
 * ─── 更新记录 ─────────────────────────────────────
 *   2026-10-20  接入画布资产 Tab（位于项目与创作之间）和 module=canvas 深链；集合左右布局由独立面板承载
 *   2026-10-15  接收 project_id/category 查询参数，支持导出结果定位项目成片
 *   2026-07-16  抽离 AssetsProjectPanel、AssetsCreativePanel 和资产卡片组合，
 *               页面入口收敛为模块切换与面板组合；同步真实行号和引用边界
 *   2026-07-24  接入 Seedance2.0素材库模块，由业务组件承载子 Tab 与文件夹展示
 *   2026-11-30  按资产模块交接切换四个正式模块，旧深链映射到新结构
 */

import { useMemo, useState } from 'react';
import CreationLoginEmptyState from '../components/creation/CreationLoginEmptyState';
import { AssetsModuleTabBar, GenerationHistoryPanel, PersonalLibraryPanel, RecycleBinPanel, SeedanceAssetLibraryPanel } from '../components/assets';
import { assetManagementApi } from '../api/assetManagement';
import { liveMaterialsApi } from '../api/liveMaterials';

// 首次访问才挂载，保留列表、滚动位置及已经解码的缩略图。账号变化由外层 key 重置。
function AssetTabPanel({ active, children }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  if (!visited && !active) return null;
  return (
    <AssetTabActivity.Provider value={active}>
      <div style={{ display: active ? 'contents' : 'none' }}>{children}</div>
    </AssetTabActivity.Provider>
  );
}

const MODULE_TABS = [
  { key: 'history', label: '生成历史' },
  { key: 'library', label: '我的资产' },
  { key: 'seedance', label: 'Seedance素材库' },
  { key: 'recycle', label: '回收站' },
];
const LEGACY_MODULE_MAP = { creative: 'history', project: 'library', canvas: 'library' };

export default function AssetsPage({ isLoggedIn, onLoginClick, ownerId, initialModule = 'history', initialSeedanceTab = 'virtual' }) {
  const entry = useMemo(() => {
    const query = new URLSearchParams(window.location.search);
    const requested = query.get('module') || initialModule;
    return LEGACY_MODULE_MAP[requested] || requested;
  }, [initialModule]);
  const [activeModule, setActiveModule] = useState(MODULE_TABS.some((tab) => tab.key === entry) ? entry : 'history');
  const accountKey = isLoggedIn ? 'authenticated-' + String(ownerId || '') : 'anonymous';

  function switchModule(module) {
    setActiveModule(module);
    const url = new URL(window.location.href);
    url.searchParams.set('module', module);
    url.searchParams.delete('project_id');
    url.searchParams.delete('category');
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }

  return (
    <div style={{
      flex: '1 1 0%',
      display: 'flex',
      flexDirection: 'column',
      overflow: 'hidden',
      height: '100%',
      paddingBottom: '24px',
      paddingRight: '24px',
    }}>
      <div key={accountKey} style={{
        flex: 1,
        display: 'flex',
        flexDirection: 'column',
        borderRadius: '10px',
        border: '1px solid #FFFFFF14',
        backgroundColor: '#161616',
        overflow: 'hidden',
      }}>
        <AssetsModuleTabBar tabs={MODULE_TABS} active={activeModule} onChange={switchModule} />
        {!isLoggedIn ? <CreationLoginEmptyState onLoginClick={onLoginClick} /> : <>
          <AssetTabPanel active={activeModule === 'history'}><GenerationHistoryPanel ownerId={ownerId} accountKey={accountKey} api={assetManagementApi} /></AssetTabPanel>
          <AssetTabPanel active={activeModule === 'library'}><PersonalLibraryPanel ownerId={ownerId} accountKey={accountKey} api={assetManagementApi} /></AssetTabPanel>
          <AssetTabPanel active={activeModule === 'seedance'}><SeedanceAssetLibraryPanel initialTab={activeModule === entry ? initialSeedanceTab : 'virtual'} api={liveMaterialsApi} assetManagementApi={assetManagementApi} /></AssetTabPanel>
          <AssetTabPanel active={activeModule === 'recycle'}><RecycleBinPanel accountKey={accountKey} api={assetManagementApi} /></AssetTabPanel>
        </>}
      </div>
    </div>
  );
}
