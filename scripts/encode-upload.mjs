// scripts/encode-upload.mjs
//
// Runs on YOUR PC (not on Hostinger).
// For every video in ./videos it:
//   1. encodes AES-128 encrypted HLS (480p / 720p / 1080p, never upscaled)
//   2. uploads the HLS folder to the selected provider under a random path
//   3. appends an UPDATE statement to ./updates.sql (run it on your MySQL DB)
//
// File naming: videos/<lessonId>.mp4  (the lesson id from your database)
//
// Requirements: Node 20.6+, ffmpeg + ffprobe in PATH
// Run (default R2): node --env-file=.env.encode scripts/encode-upload.mjs
// Run (Backblaze B2): node --env-file=.env.encode scripts/encode-upload.mjs --b2
// Run (local test): node --env-file=.env.encode scripts/encode-upload.mjs --local

import { spawn } from 'node:child_process'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'

const args = new Set(process.argv.slice(2))
const useB2 = args.has('--b2')
const useLocal = args.has('--local')

if (useB2 && useLocal) {
  console.error('Use either --local or --b2, not both.')
  process.exit(1)
}

const mode = useLocal ? 'local' : useB2 ? 'b2' : 'r2'
const {
  R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY,
  R2_BUCKET,
  B2_KEY_ID,
  B2_APPLICATION_KEY,
  B2_BUCKET,
  B2_API_BASE,
  APP_URL,
} = process.env

const requiredVariables = mode === 'local'
  ? { APP_URL }
  : mode === 'b2'
    ? { B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET, APP_URL }
    : { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, APP_URL }

for (const [name, value] of Object.entries(requiredVariables)) {
  if (!value) {
    console.error(`Missing env variable: ${name} (see .env.encode.example)`)
    process.exit(1)
  }
}

let s3
let bucket
let provider = 'r2'
let b2Authorization
const B2_RETRY_DELAYS_MS = [500, 1000, 2000, 4000, 8000]

if (mode === 'b2') {
  provider = 'b2'
} else if (mode === 'r2') {
  s3 = new S3Client({
    region: 'auto',
    endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    // Newer AWS SDK versions add checksum headers that R2 can reject
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  })
  bucket = R2_BUCKET
}

const INPUT_DIR = path.resolve('videos')
const DONE_DIR = path.join(INPUT_DIR, 'done')
const SQL_FILE = path.resolve('updates.sql')
const SEGMENT_SECONDS = 6
const UPLOAD_CONCURRENCY = 8
const B2_UPLOAD_CONCURRENCY = 1
const VIDEO_EXTENSIONS = new Set(['.mp4', '.mov', '.mkv', '.webm'])
const RENDITIONS = [
  { name: '480p', height: 480 },
  { name: '720p', height: 720 },
  { name: '1080p', height: 1080 },
]

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] })
    let stdout = ''
    let stderr = ''
    child.stdout.on('data', (d) => (stdout += d))
    child.stderr.on('data', (d) => (stderr += d))
    child.on('error', reject) // e.g. ffmpeg not installed / not in PATH
    child.on('close', (code) =>
      code === 0
        ? resolve(stdout)
        : reject(new Error(`${cmd} exited with code ${code}\n${stderr}`)),
    )
  })
}

async function probe(file) {
  const out = await run('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height:format=duration',
    '-of', 'json',
    file,
  ])
  const json = JSON.parse(out)
  return {
    width: json.streams[0].width,
    height: json.streams[0].height,
    duration: parseFloat(json.format.duration),
  }
}

async function encodeRenditions(input, hlsDir, keyInfoPath, info) {
  let targets = RENDITIONS.filter((r) => r.height <= info.height)
  if (targets.length === 0) {
    const h = info.height - (info.height % 2)
    targets = [{ name: `${h}p`, height: h }]
  }

  const variants = []
  for (const r of targets) {
    const dir = path.join(hlsDir, r.name)
    await fs.mkdir(dir, { recursive: true })
    console.log(`  encoding ${r.name} ...`)

    await run('ffmpeg', [
      '-y', '-i', input,
      '-vf', `scale=-2:${r.height}`,
      '-c:v', 'libx264', '-profile:v', 'main', '-crf', '26', '-preset', 'medium',
      '-sc_threshold', '0',
      '-force_key_frames', `expr:gte(t,n_forced*${SEGMENT_SECONDS})`,
      '-c:a', 'aac', '-b:a', '96k', '-ac', '2',
      '-hls_time', String(SEGMENT_SECONDS),
      '-hls_playlist_type', 'vod',
      '-hls_flags', 'independent_segments',
      '-hls_key_info_file', keyInfoPath,
      '-hls_segment_filename', path.join(dir, 'seg_%04d.ts'),
      path.join(dir, 'video.m3u8'),
    ])

    // Real average bandwidth from the encoded segment sizes
    const segments = (await fs.readdir(dir)).filter((f) => f.endsWith('.ts'))
    let bytes = 0
    for (const f of segments) bytes += (await fs.stat(path.join(dir, f))).size

    variants.push({
      name: r.name,
      height: r.height,
      width: Math.round((info.width * r.height) / info.height / 2) * 2,
      bandwidth: Math.round(((bytes * 8) / info.duration) * 1.15),
    })
  }
  return variants
}

function masterPlaylist(variants) {
  const lines = ['#EXTM3U', '#EXT-X-VERSION:3']
  for (const v of [...variants].sort((a, b) => a.bandwidth - b.bandwidth)) {
    lines.push(
      `#EXT-X-STREAM-INF:BANDWIDTH=${v.bandwidth},RESOLUTION=${v.width}x${v.height}`,
      `${v.name}/video.m3u8`,
    )
  }
  return lines.join('\n') + '\n'
}

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(full)
    else yield full
  }
}

const CONTENT_TYPES = {
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/MP2T',
  '.key': 'application/octet-stream',
}

class B2HttpError extends Error {
  constructor(status, code, message) {
    super(`B2 request failed (${code}): ${message}`)
    this.name = 'B2HttpError'
    this.status = status
  }
}

function b2ApiBase() {
  return (B2_API_BASE || b2Authorization.apiUrl).replace(/\/+$/, '')
}

async function b2ErrorFromResponse(response) {
  let body
  try {
    body = await response.json()
  } catch {
    body = {}
  }
  const code = typeof body.code === 'string' ? body.code : String(response.status)
  const message = typeof body.message === 'string' ? body.message : response.statusText || 'Unknown error'
  return new B2HttpError(response.status, code, message)
}

async function authorizeB2() {
  const baseUrl = (B2_API_BASE || 'https://api.backblazeb2.com').replace(/\/+$/, '')
  const credentials = Buffer.from(`${B2_KEY_ID}:${B2_APPLICATION_KEY}`).toString('base64')
  const response = await fetch(`${baseUrl}/b2api/v3/b2_authorize_account`, {
    headers: { Authorization: `Basic ${credentials}` },
  })

  if (response.status === 401) {
    throw new Error('B2 authorization failed (401). Check B2_KEY_ID and B2_APPLICATION_KEY.')
  }
  if (!response.ok) throw await b2ErrorFromResponse(response)

  const result = await response.json()
  const storageApi = result.apiInfo?.storageApi
  const apiUrl = storageApi?.apiUrl || result.apiUrl
  if (!result.authorizationToken || !result.accountId || !apiUrl) {
    throw new Error('B2 authorization response is missing authorizationToken, accountId, or apiUrl.')
  }

  b2Authorization = {
    authorizationToken: result.authorizationToken,
    accountId: result.accountId,
    apiUrl,
    bucketId: storageApi?.bucketId || result.allowed?.bucketId || b2Authorization?.bucketId,
  }
}

async function b2ApiRequest(apiName, body) {
  for (let authRetry = 0; authRetry < 2; authRetry += 1) {
    const response = await fetch(`${b2ApiBase()}/b2api/v3/${apiName}`, {
      method: 'POST',
      headers: {
        Authorization: b2Authorization.authorizationToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })

    if (response.status === 401 && authRetry === 0) {
      await authorizeB2()
      continue
    }
    if (!response.ok) throw await b2ErrorFromResponse(response)
    return response.json()
  }

  throw new Error(`B2 ${apiName} failed after re-authorization.`)
}

async function initializeB2() {
  await authorizeB2()
  if (!b2Authorization.bucketId) {
    const result = await b2ApiRequest('b2_list_buckets', {
      accountId: b2Authorization.accountId,
      bucketName: B2_BUCKET,
    })
    b2Authorization.bucketId = result.buckets?.[0]?.bucketId
  }
  if (!b2Authorization.bucketId) {
    throw new Error(`B2 bucket "${B2_BUCKET}" was not found.`)
  }
}

function encodeB2FileName(objectKey) {
  return objectKey.split('/').map((s) => encodeURIComponent(s)).join('/')
}

async function uploadB2Object(objectKey, bytes, mimeType, cacheControl) {
  for (let retry = 0; ; retry += 1) {
    try {
      const upload = await b2ApiRequest('b2_get_upload_url', {
        bucketId: b2Authorization.bucketId,
      })
      if (!upload.uploadUrl || !upload.authorizationToken) {
        throw new Error('B2 upload URL response is missing uploadUrl or authorizationToken.')
      }
      const response = await fetch(upload.uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: upload.authorizationToken,
          'X-Bz-File-Name': encodeB2FileName(objectKey),
          'Content-Type': mimeType,
          'X-Bz-Content-Sha1': createHash('sha1').update(bytes).digest('hex'),
          'X-Bz-Info-b2-cache-control': encodeURIComponent(cacheControl),
        },
        body: bytes,
      })

      if (response.status === 401) {
        await authorizeB2()
        throw new B2HttpError(401, 'unauthorized', 'Upload authorization expired.')
      }
      if (!response.ok) throw await b2ErrorFromResponse(response)
      return
    } catch (error) {
      const retryable = error instanceof TypeError
        || (error instanceof B2HttpError && (error.status === 401 || error.status >= 500))
      if (!retryable || retry >= B2_RETRY_DELAYS_MS.length) throw error

      const delayMs = B2_RETRY_DELAYS_MS[retry]
      await new Promise((resolve) => setTimeout(resolve, delayMs))
    }
  }
}

async function uploadDir(hlsDir, prefix) {
  const files = []
  for await (const f of walk(hlsDir)) files.push(f)

  let next = 0
  async function worker() {
    while (next < files.length) {
      const localFilePath = files[next++]
      const ext = path.extname(localFilePath)
      const bucketName = bucket
      const objectKey = prefix + path.relative(hlsDir, localFilePath).split(path.sep).join('/')
      const mimeType = CONTENT_TYPES[ext] ?? 'application/octet-stream'
      const stat = await fs.stat(localFilePath)
      const buf = await fs.readFile(localFilePath)
      if (buf.length === 0 || stat.size === 0) {
        throw new Error(`Cannot upload empty file "${localFilePath}": 0 bytes.`)
      }
      const cacheControl = ext === '.ts'
        ? 'public, max-age=31536000, immutable'
        : 'public, max-age=300'

      if (mode === 'b2') {
        await uploadB2Object(
          objectKey,
          buf,
          ext === '.ts' ? 'video/mp2t' : mimeType,
          cacheControl,
        )
      } else {
        const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength)
        await s3.send(
          new PutObjectCommand({
            Bucket: bucketName,
            Key: objectKey,
            Body: bytes,
            ContentLength: bytes.byteLength,
            ContentType: mimeType,
            CacheControl: cacheControl,
          }),
        )
      }
    }
  }
  const concurrency = mode === 'b2' ? B2_UPLOAD_CONCURRENCY : UPLOAD_CONCURRENCY
  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, worker))
  console.log(`  uploaded ${files.length} files`)
}

async function copyHlsDir(hlsDir, prefix) {
  const destination = path.resolve('public', 'hls-test', ...prefix.split('/').filter(Boolean))
  await fs.mkdir(path.dirname(destination), { recursive: true })
  await fs.cp(hlsDir, destination, { recursive: true })
  console.log(`  copied files to ${path.relative(process.cwd(), destination)}`)
}

async function processVideo(fileName) {
  const lessonId = path.parse(fileName).name
  if (!/^[A-Za-z0-9_-]+$/.test(lessonId)) {
    throw new Error(`"${fileName}": file name must be the lesson id (letters, numbers, - and _ only)`)
  }

  const input = path.join(INPUT_DIR, fileName)
  console.log(`\n${fileName}`)

  // Work in a temp folder. The key lives in "secret/" and is NEVER uploaded.
  const work = await fs.mkdtemp(path.join(os.tmpdir(), 'learnhub-'))
  try {
    const info = await probe(input)
    const hlsDir = path.join(work, 'hls')
    const secretDir = path.join(work, 'secret')
    await fs.mkdir(hlsDir, { recursive: true })
    await fs.mkdir(secretDir, { recursive: true })

    const keyBytes = randomBytes(16)
    const keyPath = path.join(secretDir, 'enc.key')
    const keyInfoPath = path.join(secretDir, 'enc.keyinfo')
    await fs.writeFile(keyPath, keyBytes)

    // Line 1 = URI written into the playlist, line 2 = local key file
    const keyUri = `${APP_URL.replace(/\/$/, '')}/api/lessons/${lessonId}/key`
    await fs.writeFile(keyInfoPath, `${keyUri}\n${keyPath.replaceAll('\\', '/')}\n`)

    const variants = await encodeRenditions(input, hlsDir, keyInfoPath, info)
    await fs.writeFile(path.join(hlsDir, 'master.m3u8'), masterPlaylist(variants))

    const prefix = `v/${randomUUID()}/`
    if (mode === 'local') await copyHlsDir(hlsDir, prefix)
    else await uploadDir(hlsDir, prefix)

    await fs.appendFile(
      SQL_FILE,
      `UPDATE \`Lesson\` SET provider='${provider}', hlsPath='${prefix}master.m3u8', hlsKey='${keyBytes.toString('hex')}' WHERE id='${lessonId}';\n`,
    )

    await fs.mkdir(DONE_DIR, { recursive: true })
    await fs.rename(input, path.join(DONE_DIR, fileName))
    console.log(`  done -> ${prefix}master.m3u8`)
  } finally {
    await fs.rm(work, { recursive: true, force: true })
  }
}

async function main() {
  if (mode === 'b2') await initializeB2()
  await fs.mkdir(INPUT_DIR, { recursive: true })
  const files = (await fs.readdir(INPUT_DIR, { withFileTypes: true }))
    .filter((e) => e.isFile() && VIDEO_EXTENSIONS.has(path.extname(e.name).toLowerCase()))
    .map((e) => e.name)
    .sort()

  if (files.length === 0) {
    console.log('No videos found in ./videos (name them <lessonId>.mp4)')
    return
  }

  const failed = []
  for (const f of files) {
    try {
      await processVideo(f)
    } catch (err) {
      console.error(`  FAILED: ${err instanceof Error ? err.stack ?? err.message : String(err)}`)
      failed.push(f)
    }
  }

  console.log(`\nFinished: ${files.length - failed.length}/${files.length} ok`)
  if (failed.length) console.log('Failed (still in ./videos, fix and re-run):', failed.join(', '))
  console.log('Next: run updates.sql on your database. Do NOT commit or share that file (it contains keys).')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
