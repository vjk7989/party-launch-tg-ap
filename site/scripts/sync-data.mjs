import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const from = path.resolve(here, '..', '..', 'kg', 'exports')
const out = path.resolve(here, '..', 'src', 'data')
fs.mkdirSync(out, { recursive: true })

const files = fs.readdirSync(from).filter((f) => f.endsWith('.json'))
if (files.length === 0) throw new Error(`no exports found in ${from}`)
for (const f of files) fs.copyFileSync(path.join(from, f), path.join(out, f))
