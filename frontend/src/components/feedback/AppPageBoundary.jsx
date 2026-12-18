import { StartupSuspense as Suspense } from './AppStartupLoading';
import LoadingAnimation from '../LoadingAnimation';
import PageErrorBoundary from './PageErrorBoundary';

// 首次启动由统一遮罩承接，后续页面切换仍显示品牌动画。
export default function AppPageBoundary({ children }) {
  return (
    <PageErrorBoundary
      reloadOnRetry
      title="页面加载失败"
      description="页面加载或运行出现异常，请复制错误信息后重新加载。重新加载可能丢失未保存的内容。"
    >
      <Suspense fallback={
        <div role="status" className="flex min-h-screen items-center justify-center p-[32px] text-text-secondary text-font-size-14">
          <LoadingAnimation width={140} />
        </div>
      }>
        {children}
      </Suspense>
    </PageErrorBoundary>
  );
}
