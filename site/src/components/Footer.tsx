import { ArrowUp, Download } from 'lucide-react'
import meta from '@/data/meta.json'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** '2026-12-20' -> '20 Dec 2026' */
export const formatAsOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

export const REPO_URL = 'https://github.com/vjk7989/party-launch-tg-ap'
export const DISCLAIMER =
  'This site documents reported reality and the law. It is not legal, tax or financial advice. Bribery and vote-buying appear only as documented risks, never as guidance.'

export function Footer() {
  const link = 'rounded-md underline underline-offset-4 hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring'
  return (
    <footer className="border-t bg-card">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-10 text-sm text-muted-foreground md:px-8">
        <p className="max-w-[68ch]">{DISCLAIMER}</p>
        <p className="tabular-nums">
          As of {formatAsOf(meta.as_of)} · {meta.sources} sources · {meta.facts} facts
        </p>
        <nav aria-label="Footer" className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <a href="./Party-Dossier-TG-AP.pdf" download className={`${link} inline-flex min-h-11 items-center gap-1.5`}>
            <Download className="size-4" aria-hidden />PDF dossier
          </a>
          <a href="./Party-Pitch-TG-AP.pdf" download className={`${link} inline-flex min-h-11 items-center gap-1.5`}>
            <Download className="size-4" aria-hidden />Pitch deck (PDF, {meta.deck_pages} slides)
          </a>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className={`${link} inline-flex min-h-11 items-center`}>GitHub repository</a>
          <a href="#top" className={`${link} inline-flex min-h-11 items-center gap-1.5`}>
            <ArrowUp className="size-4" aria-hidden />Back to top
          </a>
        </nav>
      </div>
    </footer>
  )
}
