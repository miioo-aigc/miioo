import HomeLogo from '../../components/home/HomeLogo'
import { LoginButton } from '../../components/home/HomeHeaderActions'

export default function AboutHeader() {
  const handleLogin = () => {
    // 统一回首页，由首页检测登录态：已登录直接进入，未登录自动弹登录框。
    window.location.assign('/?login=1')
  }

  return (
    <header className="flex h-16 items-center justify-between gap-6 px-6">
      <a href="/" aria-label="返回 miioo AI 首页" className="inline-flex shrink-0 items-center">
        <HomeLogo />
      </a>
      <LoginButton label="马上使用" onClick={handleLogin} />
    </header>
  )
}
