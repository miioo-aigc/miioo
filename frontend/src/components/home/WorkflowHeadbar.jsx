import AccountMenu from '../AccountMenu';
import HomeLogo from './HomeLogo';
import HomeTrialEntry from './HomeTrialEntry';
import { LoginButton } from './HomeHeaderActions';
import { WorkflowStepTabs } from './WorkflowStepTabs';

function WorkflowHeadbar({ activeStep, onStepChange, unlockedSteps, isLoggedIn, currentUser, onLoginClick, onLogout, onOpenProfile, onLogoClick, storageUsage, storageError, onRefreshStorage, onGoToAssets }) {
  return (
    <div className="[font-synthesis:none] flex items-center justify-between gap-[37px] self-stretch h-[60px] relative shrink-0 antialiased px-[24px]">
      {/* 2026-10-29 与首页共用品牌标志及默认尺寸。 */}
      <HomeLogo clickable onClick={onLogoClick} />

      {/* 右侧认证入口 */}
      <div className="flex items-center gap-[24px] p-0">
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

      <WorkflowStepTabs activeStep={activeStep} onStepChange={onStepChange} unlockedSteps={unlockedSteps} />

    </div>
  );
}

export { WorkflowHeadbar };
