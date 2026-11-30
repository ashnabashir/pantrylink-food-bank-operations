import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'

const root = new URL('..', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1')
const ignored = new Set(['node_modules', 'dist', '.git', 'coverage', 'package-lock.json'])
const textExtensions = /\.(?:ts|tsx|js|mjs|json|md|css|html|yml|yaml|env)$/i
const rules = [
  ['private key', /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g],
  ['generic secret assignment', /\b(?:api[_-]?key|secret|password|token)\s*[:=]\s*["'][^"'$\s]{10,}["']/gi],
  ['GitHub token', /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g],
  ['AWS access key', /\bAKIA[0-9A-Z]{16}\b/g],
  ['non-fictional email', /(?<![A-Z0-9._%+-])(?!229066835\+ashnabashir@users\.noreply\.github\.com\b)[A-Z0-9._%+-]+@(?![^.\s@]+\.example\b|example\.invalid\b)[A-Z0-9.-]+\.[A-Z]{2,}\b/gi],
  ['US SSN-like number', /\b\d{3}-\d{2}-\d{4}\b/g],
]

async function files(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const found = []
  for (const entry of entries) {
    if (ignored.has(entry.name) || entry.name.endsWith('.zip')) continue
    const path = join(directory, entry.name)
    if (entry.isDirectory()) found.push(...await files(path))
    else if (textExtensions.test(entry.name)) found.push(path)
  }
  return found
}

const findings = []
for (const file of await files(root)) {
  if (file.endsWith('scan-safety.mjs')) continue
  const text = await readFile(file, 'utf8')
  const lines = text.split(/\r?\n/)
  for (const [label, pattern] of rules) {
    pattern.lastIndex = 0
    for (let index = 0; index < lines.length; index += 1) {
      pattern.lastIndex = 0
      if (pattern.test(lines[index])) findings.push(`${relative(root, file)}:${index + 1} ${label}`)
    }
  }
}

if (findings.length) {
  console.error('Safety scan found patterns requiring review:')
  findings.forEach((finding) => console.error(`- ${finding}`))
  process.exitCode = 1
} else {
  console.log('Safety scan passed: no credential or non-fictional PII patterns detected.')
}
