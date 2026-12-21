/**
 * @file HomeHeader.jsx
 * @structure-index
 *
 * ─── 展示层 ─────────────────────────────────────────────────────
 *   HomeHeader                                                   首页无项目状态下的 Logo 和认证入口组合
 *
 * ─── 依赖边界 ──────────────────────────────────────────────────
 *   仅接收认证资料和显式动作回调；不读取 Home 状态、不调用 API、不执行存储副作用。
 *
 * ─── 更新记录 ──────────────────────────────────────────────────
 *   2026-07-16  从 Home.jsx 抽离无项目头部组合；认证判断与业务回调由页面传入
 */

import AccountMenu from '../AccountMenu';
import { LoginButton } from './HomeHeaderActions';
import HomeLogo from './HomeLogo';
import HomeTrialEntry from './HomeTrialEntry';

export default function HomeHeader({
  activeKey,
  isLoggedIn,
  currentUser = {},
  onLogoClick,
  onLoginClick,
  onLogout,
  onOpenProfile,
  storageUsage,
  storageError,
  onRefreshStorage,
  onGoToAssets,
}) {
  return (
    <div className="flex items-center px-[24px] py-[12px] justify-between gap-[37px] self-stretch">
      <HomeLogo clickable={activeKey !== 'home'} onClick={onLogoClick} />
      <div className="flex items-center gap-[16px] p-0">
        <HomeTrialEntry key={isLoggedIn ? currentUser?.id ?? "pending" : "guest"} isLoggedIn={isLoggedIn} ownerId={currentUser?.id} />
        {isLoggedIn ? (
          <AccountMenu
            nickname={currentUser.nickname ?? ''}
            phone={currentUser.phone_bound ? (currentUser.phone ?? '已绑定') : '未绑定'}
            wechat={currentUser.wechat_bound ? (currentUser.wechat ?? '已绑定') : '未绑定'}
            avatarUrl={currentUser.avatar_url ?? ''}
            onLogout={onLogout}
            onOpenProfile={onOpenProfile}
            storageUsage={storageUsage}
            storageError={storageError}
            onRefreshStorage={onRefreshStorage}
            onGoToAssets={onGoToAssets}
          />
        ) : (
          <LoginButton onClick={onLoginClick} />
        )}
      </div>
    </div>
  );
}
