import { lazy } from 'react'
const OnelinkCallback = lazy(() => import('./components/auth/OnelinkCallback'))
const WechatQrComplete = lazy(() => import('./components/auth/WechatQrComplete'))
const WechatBindingComplete = lazy(() => import('./components/auth/WechatBindingComplete'))
const Home = lazy(() => import('./pages/Home'))
const CompositionEditorPage = lazy(() => import('./pages/CompositionEditorPage'))
const SharedCanvasPage = lazy(() => import('./pages/SharedCanvasPage'))
import { parseCanvasShareRoute } from './components/canvas/CanvasShareLink'
import { WECHAT_BINDING_CALLBACK } from './utils/WechatBindingFlow'
import LiquidGlassDefs from './components/LiquidGlassDefs'
import { StartupSuspense as Suspense } from './components/feedback/AppStartupLoading'
import GlobalToast from './components/feedback/GlobalToast'
import AppPageBoundary from './components/feedback/AppPageBoundary'
import VideoEditNotice from './components/video-edit/VideoEditNotice'

function App({ onelinkCallback, wechatBindingCallback }) {
  const shareRoute = parseCanvasShareRoute(window.location.pathname)

  if (onelinkCallback) {
    return <Suspense fallback={null}><OnelinkCallback capture={onelinkCallback} /></Suspense>
  }

  if (window.location.pathname === '/auth/wechat/qr-complete') {
    return <Suspense fallback={null}><WechatQrComplete /></Suspense>
  }

  if (wechatBindingCallback || window.location.pathname === WECHAT_BINDING_CALLBACK) {
    return <Suspense fallback={null}><WechatBindingComplete /></Suspense>
  }

  return (
    <>
      <LiquidGlassDefs />
      <Suspense fallback={null}>
        {shareRoute ? (
          <SharedCanvasPage token={shareRoute.token} />
        ) : window.location.pathname.replace(/\/+$/, '') === '/editor' ? (
          <CompositionEditorPage />
        ) : (
          <AppPageBoundary key="home">
            <Home onProjectCreated={() => {}} />
          </AppPageBoundary>
        )}
      </Suspense>
      <GlobalToast />
      <VideoEditNotice />
    </>
  )
}

export default App
