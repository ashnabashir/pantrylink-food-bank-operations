import { readdir, readFile } from 'node:fs/promises'
import { extname, join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const included = new Set(['.ts', '.tsx', '.css', '.mjs', '.md', '.html'])
const ignored = new Set(['node_modules', 'dist', '.git', 'coverage'])

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const found = []
  for (const entry of entries) {
    if (ignored.has(entry.name)) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) found.push(...await files(path))
    else if (included.has(extname(entry.name))) found.push(path)
  }
  return found
}

const counts = []
for (const file of await files(root)) {
  const contents = await readFile(file, 'utf8')
  const lines = contents.split(/\r?\n/)
  const substantive = lines.filter((line) => {
    const trimmed = line.trim()
    return trimmed && !trimmed.startsWith('//') && !trimmed.startsWith('/*') && !trimmed.startsWith('*')
  }).length
  counts.push({ file: relative(root, file), substantive })
}
counts.sort((a, b) => b.substantive - a.substantive)
const total = counts.reduce((sum, entry) => sum + entry.substantive, 0)
const sourceFiles = counts.filter((entry) => entry.file.startsWith(`src${process.platform === 'win32' ? '\\' : '/'}`))
const source = sourceFiles.reduce((sum, entry) => sum + entry.substantive, 0)
const productSource = sourceFiles
  .filter((entry) => !/(?:^|[\\/])(?:seed|fixtures?)(?:[\\/.]|$)/i.test(entry.file)
    && !/[\\/](?:generated|fixtures?)[\\/]/i.test(entry.file)
    && !/[\\/][^\\/]*\.(?:test|spec)\.[^\\/]+$/i.test(entry.file))
  .reduce((sum, entry) => sum + entry.substantive, 0)

console.log('First-party substantive LOC (blank/comment-only lines excluded)')
console.log(`Total: ${total}`)
console.log(`Application source (includes tests and seed): ${source}`)
console.log(`Product source (tests, fixtures, and seed excluded): ${productSource}`)
console.log(`Files: ${counts.length}`)
console.log('\nLargest files:')
for (const entry of counts.slice(0, 12)) console.log(`${String(entry.substantive).padStart(5)}  ${entry.file}`)
