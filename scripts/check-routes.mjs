import { existsSync, readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const codeExtensions = new Set(['.js', '.jsx', '.mjs', '.ts', '.tsx'])
const publicLinkAllowlist = {
  label: 'View public page',
  target: '_blank',
  rel: 'noopener',
}

function collectFiles(directory) {
  if (!existsSync(directory)) return []

  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name)
    if (entry.isDirectory()) return collectFiles(entryPath)
    return codeExtensions.has(path.extname(entry.name)) ? [entryPath] : []
  })
}

function readSegment(relativePath, startMarker, endMarker) {
  const filePath = path.join(root, relativePath)
  const source = readFileSync(filePath, 'utf8')
  const start = source.indexOf(startMarker)
  if (start < 0) throw new Error(`Could not find "${startMarker}" in ${relativePath}`)

  const end = endMarker ? source.indexOf(endMarker, start + startMarker.length) : source.length
  if (endMarker && end < 0) throw new Error(`Could not find "${endMarker}" in ${relativePath}`)

  return { filePath, source: source.slice(start, end) }
}

function scanInputs() {
  const filePaths = [
    ...collectFiles(path.join(root, 'app', 'admin')),
    ...collectFiles(path.join(root, 'app', 'api', 'admin')),
    ...collectFiles(path.join(root, 'components')).filter((filePath) =>
      path.basename(filePath).startsWith('admin-'),
    ),
    path.join(root, 'proxy.ts'),
    path.join(root, 'admin-auth.ts'),
  ]
  const inputs = filePaths.map((filePath) => ({ filePath, source: readFileSync(filePath, 'utf8') }))

  inputs.push(
    readSegment(
      'components/learnhub/managed-portals.tsx',
      'export function AdminPortal(',
      '\ntype AdminRecord',
    ),
    readSegment(
      'components/learnhub/managed-portals.tsx',
      'type AdminRecord',
    ),
    readSegment(
      'components/learnhub/database-portals.tsx',
      'export async function AdminDashboardServer(',
      'export async function AdminLoginServer(',
    ),
    readSegment(
      'components/learnhub/database-portals.tsx',
      'export async function AdminLoginServer(',
    ),
    readSegment(
      'app/actions/auth.ts',
      'export async function logoutAdmin(',
      'export async function logoutStudent(',
    ),
  )

  return [...new Map(inputs.map((input) => [
    `${input.filePath}:${input.source.slice(0, 40)}`,
    input,
  ])).values()]
}

const navigationPatterns = [
  {
    kind: 'href',
    regex: /\bhref\s*=\s*(?:"([^"]+)"|'([^']+)'|\{\s*"([^"]+)"|'([^']+)'|`([^`]+)`\s*\})/g,
  },
  { kind: 'href', regex: /\bhref\s*:\s*(['"`])([^'"`]+)\1/g, valueIndex: 2 },
  { kind: 'router navigation', regex: /\brouter\.(?:push|replace)\s*\(\s*(['"`])([^'"`]+)\1/g, valueIndex: 2 },
  { kind: 'redirect', regex: /\b(?:permanentRedirect|redirect)\s*\(\s*(['"`])([^'"`]+)\1/g, valueIndex: 2 },
  { kind: 'redirect', regex: /\bnew\s+URL\s*\(\s*(['"`])([^'"`]+)\1/g, valueIndex: 2 },
  { kind: 'location navigation', regex: /\b(?:window\.)?location(?:\.(?:href|assign|replace))?\s*(?:=\s*|\(\s*)(['"`])([^'"`]+)\1/g, valueIndex: 2 },
  { kind: 'redirectTo', regex: /\bredirectTo\s*:\s*(['"`])([^'"`]+)\1/g, valueIndex: 2 },
  { kind: 'form action', regex: /\baction\s*=\s*(['"`])([^'"`]+)\1/g, valueIndex: 2 },
]

function getTarget(match, pattern) {
  if (pattern.valueIndex) return match[pattern.valueIndex]
  return match.slice(1).find(Boolean)
}

function isAdminTarget(target) {
  const pathname = target.split(/[?#]/, 1)[0]
  return pathname === '/admin'
    || pathname.startsWith('/admin/')
    || pathname === '/api/admin'
    || pathname.startsWith('/api/admin/')
}

function isNonPageLink(target) {
  return target === '#'
    || target.startsWith('#')
    || /^(mailto|tel|sms):/i.test(target)
}

function hasPublicLinkAllowlist(source, targetIndex) {
  const linkStart = Math.max(source.lastIndexOf('<Link', targetIndex), source.lastIndexOf('<a', targetIndex))
  if (linkStart < 0) return false

  const tagName = source.startsWith('<Link', linkStart) ? 'Link' : 'a'
  const tagEnd = source.indexOf('>', targetIndex)
  if (tagEnd < 0) return false

  const openTag = source.slice(linkStart, tagEnd + 1)
  const closingTag = source.indexOf(`</${tagName}>`, tagEnd + 1)
  if (closingTag >= 0 && closingTag < targetIndex) return false
  const contents = source.slice(tagEnd + 1, closingTag < 0 ? undefined : closingTag)
  const hasTarget = new RegExp(`\\btarget\\s*=\\s*(?:["']${publicLinkAllowlist.target}["']|\\{\\s*["']${publicLinkAllowlist.target}["']\\s*\\})`).test(openTag)
  const relMatch = openTag.match(/\brel\s*=\s*(?:["']([^"']+)["']|\{\s*["']([^"']+)["']\s*\})/)
  const relValues = relMatch?.[1] ?? relMatch?.[2] ?? ''

  return hasTarget
    && relValues.split(/\s+/).includes(publicLinkAllowlist.rel)
    && contents.includes(publicLinkAllowlist.label)
}

const violations = []

for (const { filePath, source } of scanInputs()) {
  const relativePath = path.relative(root, filePath).split(path.sep).join('/')

  for (const pattern of navigationPatterns) {
    for (const match of source.matchAll(pattern.regex)) {
      const target = getTarget(match, pattern)
      if (!target || isAdminTarget(target) || isNonPageLink(target)) continue
      if (pattern.kind === 'href' && hasPublicLinkAllowlist(source, match.index)) continue

      const line = source.slice(0, match.index).split('\n').length
      violations.push(
        `${relativePath}:${line}: ${pattern.kind} targets public route "${target}". `
        + `Use an adminRoutes helper, or an explicit "${publicLinkAllowlist.label}" link `
        + `with target="_blank" and rel containing "${publicLinkAllowlist.rel}".`,
      )
    }
  }
}

if (violations.length) {
  console.error('Admin route check failed:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exitCode = 1
} else {
  console.log('Admin route check passed.')
}
