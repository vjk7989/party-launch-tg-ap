import { FactDialog } from '@/components/FactChip'
import { Footer } from '@/components/Footer'
import { Nav } from '@/components/Nav'
import SourceRegister from '@/components/SourceRegister'
import { TooltipProvider } from '@/components/ui/tooltip'
import { useHashTarget } from '@/hooks/useHashTarget'
import Compliance from '@/sections/Compliance'
import Evidence from '@/sections/Evidence'
import Hero from '@/sections/Hero'
import Method from '@/sections/Method'
import Money from '@/sections/Money'
import Organisation from '@/sections/Organisation'
import Overview from '@/sections/Overview'
import Process from '@/sections/Process'
import Seats from '@/sections/Seats'

// Final: section developers only replace their own files in src/sections and src/components.
export default function App() {
  useHashTarget()
  return (
    <TooltipProvider>
      <Nav />
      <main id="main" tabIndex={-1}>
        <Hero />
        <Overview />
        <Process />
        <Compliance />
        <Seats />
        <Organisation />
        <Money />
        <Evidence />
        <Method />
        <SourceRegister />
      </main>
      <Footer />
      <FactDialog />
    </TooltipProvider>
  )
}
