import { access, readFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { join } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const required = [
  'README.md',
  'docs/ARCHITECTURE.md',
  'docs/DATA_MODEL.md',
  'docs/INTERVIEW_TALKING_POINTS.md',
  'docs/OWNERSHIP_DECLARATION.md',
  'SECURITY.md',
  'SUBMISSION_CHECKLIST.md',
  '.gitignore',
]
const failures = []

for (const path of required) {
  try { await access(join(root, path)) } catch { failures.push(`Missing required file: ${path}`) }
}

try {
  const ignore = await readFile(join(root, '.gitignore'), 'utf8')
  if (!ignore.includes('node_modules') || !ignore.includes('dist')) failures.push('.gitignore must exclude node_modules and dist')
} catch { /* missing file is already reported */ }

try {
  const remote = execFileSync('git', ['remote', '-v'], { cwd: root, encoding: 'utf8' }).trim()
  if (remote) failures.push('Repository must not have a remote for submission')
  const email = execFileSync('git', ['config', 'user.email'], { cwd: root, encoding: 'utf8' }).trim()
  if (!email.endsWith('example.invalid')) failures.push('Git commit email must end in example.invalid')
  const tracked = execFileSync('git', ['ls-files'], { cwd: root, encoding: 'utf8' }).split(/\r?\n/)
  if (tracked.some((path) => path.startsWith('node_modules/') || path.startsWith('dist/'))) failures.push('Dependencies or build output are tracked')
} catch {
  failures.push('Git repository is not initialized or cannot be inspected')
}

if (failures.length) {
  console.error('Repository verification failed:')
  failures.forEach((failure) => console.error(`- ${failure}`))
  process.exitCode = 1
} else {
  console.log('Repository verification passed: docs, ignores, identity, tracked files, and remotes are safe.')
}
