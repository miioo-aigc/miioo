import HomeLogo from '../../components/home/HomeLogo'

export default function AboutFooter() {
  return (
    <footer className="border-t border-white/10 bg-[#0d0d12] px-6 py-10 md:px-10">
      <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-4">
          <a href="/" aria-label="返回 miioo AI 首页" className="inline-flex shrink-0 items-center">
            <HomeLogo width="82" height={24.72} />
          </a>
          <span className="h-5 w-px bg-white/15" aria-hidden="true" />
          <span className="text-sm text-white/50">让想象，在这里发生</span>
        </div>

        <nav aria-label="关于页导航" className="flex items-center gap-6">
          <a href="/" className="text-sm text-white/60 transition-colors hover:text-white">
            返回首页
          </a>
          <a href="/?login=1" className="text-sm text-[#2DC3E1] transition-colors hover:text-[#7DE5FA]">
            开始创作
          </a>
        </nav>
      </div>

      <div className="mx-auto mt-8 flex w-full max-w-[1280px] flex-col gap-2 border-t border-white/5 pt-6 text-xs leading-6 text-white/35 md:flex-row md:items-center md:justify-between">
        <span>miioo AI · 从一个想法开始，完成你的漫剧与短片</span>
        <span>
          ©2026 Miioo AI · 济南三福瑞科技有限公司 · 鲁ICP备
          <a
            href="https://beian.miit.gov.cn/"
            target="_blank"
            rel="noreferrer"
            className="transition-colors hover:text-white/60"
          >
            2026030778号
          </a>
        </span>
      </div>
    </footer>
  )
}
