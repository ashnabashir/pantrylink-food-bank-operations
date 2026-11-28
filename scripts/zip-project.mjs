import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { zipSync } from 'fflate'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const destination = join(root, 'pantrylink-submission.zip')
await rm(destination, { force: true })

const ignored = new Set(['node_modules', 'dist', 'coverage'])
async function collect(directory, output = {}) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (ignored.has(entry.name) || entry.name.endsWith('.zip')) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) await collect(path, output)
    else output[relative(root, path).replaceAll('\\', '/')] = new Uint8Array(await readFile(path))
  }
  return output
}

const contents = zipSync(await collect(root), { level: 9 })
await writeFile(destination, contents)
console.log(`Created ${destination}`)
console.log(`Archive bytes: ${contents.length}`)
