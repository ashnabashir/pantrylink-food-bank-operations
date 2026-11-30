import { readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { zipSync } from 'fflate'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const destination = join(root, '..', 'pantrylink-submission.zip')
const archiveRoot = 'pantrylink'
await rm(destination, { force: true })

const ignoredDirectories = new Set(['node_modules', 'dist', 'coverage', '.vite', '.cache', 'logs', 'playwright-report', 'test-results'])
const ignoredExtensions = new Set(['.zip', '.log', '.pem', '.key', '.p12', '.pfx', '.p8'])
async function collect(directory, output = {}, insideGit = false) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    const pathFromRoot = relative(root, path).replaceAll('\\', '/')
    const isGit = insideGit || pathFromRoot === '.git'
    if (!isGit && entry.isDirectory() && ignoredDirectories.has(entry.name)) continue
    if (!isGit && entry.isFile()
      && (entry.name === '.env' || (entry.name.startsWith('.env.') && entry.name !== '.env.example')
        || ignoredExtensions.has(entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase()))) continue
    if (entry.isDirectory()) {
      output[`${archiveRoot}/${pathFromRoot}/`] = new Uint8Array()
      await collect(path, output, isGit)
    } else {
      const contents = await readFile(path)
      if (contents.length > 100 * 1024 * 1024) throw new Error(`File exceeds 100 MB: ${pathFromRoot}`)
      output[`${archiveRoot}/${pathFromRoot}`] = new Uint8Array(contents)
    }
  }
  return output
}

const files = await collect(root)
const expandedBytes = Object.values(files).reduce((sum, contents) => sum + contents.length, 0)
if (expandedBytes > 800 * 1024 * 1024) throw new Error('Expanded archive would exceed 800 MB')
const contents = zipSync(files, { level: 9 })
if (contents.length > 200 * 1024 * 1024) throw new Error('Archive would exceed 200 MB')
await writeFile(destination, contents)
console.log(`Created ${destination}`)
console.log(`Archive bytes: ${contents.length}`)
console.log(`Expanded bytes: ${expandedBytes}`)
