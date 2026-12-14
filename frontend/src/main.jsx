import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { AppStartupLoading } from './components/feedback/AppStartupLoading'
import { captureOnelinkCallback } from './utils/OnelinkLoginFlow'
import { WECHAT_BINDING_CALLBACK } from './utils/WechatBindingFlow'
import { installVideoControlDragGuard } from './utils/VideoControlDragGuard'

const onelinkCallback = captureOnelinkCallback(window)
const wechatBindingCallback = window.location.pathname === WECHAT_BINDING_CALLBACK

const disposeVideoDragGuard = installVideoControlDragGuard()
if (import.meta.hot) import.meta.hot.dispose(disposeVideoDragGuard)

createRoot(document.getElementById('root')).render(
  <StrictMode>
  <AppStartupLoading><App onelinkCallback={onelinkCallback} wechatBindingCallback={wechatBindingCallback} /></AppStartupLoading>
  </StrictMode>,
)
