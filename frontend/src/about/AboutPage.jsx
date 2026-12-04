import { Hero } from './components/sections/Hero'
import { Feature01 } from './components/sections/Feature01'
import { Feature02 } from './components/sections/Feature02'
import { Feature03 } from './components/sections/Feature03'
import { Feature04 } from './components/sections/Feature04'
import AboutHeader from './components/AboutHeader'
import AboutFooter from './components/AboutFooter'

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#0d0d12] text-slate-100">
      <AboutHeader />
      <main>
        <Hero />
        <Feature01 />
        <Feature02 />
        <Feature03 />
        <Feature04 />
      </main>
      <AboutFooter />
    </div>
  )
}
