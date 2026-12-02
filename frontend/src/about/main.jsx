import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import AboutPage from './AboutPage.jsx'
import { I18nProvider } from './i18n/index'
import { installShaderContextReaper } from './lib/shader-context-reaper'
import './index.css'

// 必须先于任何着色器画布挂载，及时归还离屏 WebGL 上下文。
const disposeShaderContextReaper = installShaderContextReaper()
if (import.meta.hot) import.meta.hot.dispose(disposeShaderContextReaper)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <I18nProvider>
      <AboutPage />
    </I18nProvider>
  </StrictMode>,
)
