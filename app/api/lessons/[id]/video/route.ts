import { createHash } from 'node:crypto'
import { posix as path } from 'node:path'
import { NextResponse } from 'next/server'
import { BUNNY_VIDEO_ID_REGEX } from '@/lib/bunny'
import {
  authorizeB2Playback,
  B2PlaybackError,
  downloadB2Object,
  getMissingB2PlaybackVariables,
  hasB2PlaybackCredentials,
} from '@/lib/b2-playback'
import { checkLessonAccess } from '@/lib/lesson-access'
import { hlsBaseUrl, isFreeProvider, isHlsProvider, isVideoReady } from '@/lib/video-providers'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

function videoNotFound(id: string, reason: string) {
  console.warn('[lesson-video] Returning 404 for unavailable video.', { lessonId: id, reason })
  return NextResponse.json({ error: 'Video not ready' }, { status: 404, headers: noStore })
}

function b2FailureResponse(id: string, error: unknown, fallbackStage: 'configuration' | 'authorization' | 'download') {
  const failure = error instanceof B2PlaybackError
    ? error
    : new B2PlaybackError(
      'An unexpected B2 playback error occurred.',
      fallbackStage,
      502,
      'B2_PLAYBACK_ERROR',
    )
  const development = process.env.NODE_ENV === 'development'
  console.error('[lesson-video] B2 playback request failed.', {
    lessonId: id,
    stage: failure.stage,
    status: failure.httpStatus,
    code: failure.code,
    message: failure.message,
  })

  return NextResponse.json(
    {
      error: development
        ? failure.message
        : failure.httpStatus === 404
          ? 'Video not ready'
          : 'Video storage is unavailable',
      ...(development ? { code: failure.code, stage: failure.stage } : {}),
    },
    { status: failure.httpStatus, headers: noStore },
  )
}

function hlsAssetPrefix(hlsPath: string): string {
  return `${path.dirname(hlsPath)}/`.replace(/^\.\//, '')
}

function isWithinHlsPrefix(asset: string, prefix: string): boolean {
  return !asset.startsWith('/')
    && !asset.includes('\\')
    && path.normalize(asset) === asset
    && asset.startsWith(prefix)
    && !asset.split('/').some((part) => !part || part === '.' || part === '..')
}

function b2ProxyUrl(lessonId: string, asset: string): string {
  return `/api/lessons/${encodeURIComponent(lessonId)}/video?asset=${encodeURIComponent(asset)}`
}

function rewriteB2Playlist(text: string, asset: string, lessonId: string, prefix: string): string {
  const rewriteUri = (uri: string) => {
    if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(uri)) return uri
    const relativePath = uri.split(/[?#]/, 1)[0]
    const decodedPath = decodeURIComponent(relativePath)
    const resolved = path.normalize(path.join(path.dirname(asset), decodedPath))
    if (!isWithinHlsPrefix(resolved, prefix)) {
      throw new Error('B2 playlist references an asset outside the lesson prefix.')
    }
    return b2ProxyUrl(lessonId, resolved)
  }

  return text.split(/\r?\n/).map((line) => {
    if (!line) return line
    if (line.startsWith('#')) {
      return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => `URI="${rewriteUri(uri)}"`)
    }
    return rewriteUri(line.trim())
  }).join('\n')
}

async function serveB2Asset(lessonId: string, hlsPath: string, asset: string) {
  const prefix = hlsAssetPrefix(hlsPath)
  if (!isWithinHlsPrefix(asset, prefix)) {
    return videoNotFound(lessonId, 'requested B2 asset is outside the lesson HLS prefix')
  }

  let response: Response
  try {
    response = await downloadB2Object(asset)
  } catch (error) {
    return b2FailureResponse(lessonId, error, 'download')
  }

  const extension = path.extname(asset).toLowerCase()
  const contentType = extension === '.m3u8'
    ? 'application/vnd.apple.mpegurl'
    : extension === '.ts'
      ? 'video/mp2t'
      : 'application/octet-stream'
  const headers = { ...noStore, 'Content-Type': contentType }

  if (extension === '.m3u8') {
    try {
      const playlist = rewriteB2Playlist(await response.text(), asset, lessonId, prefix)
      return new NextResponse(playlist, { headers })
    } catch (error) {
      console.error('[lesson-video] B2 playlist could not be rewritten.', {
        lessonId,
        message: error instanceof Error ? error.message : 'Unknown playlist error',
      })
      return NextResponse.json({ error: 'Video playlist is unavailable' }, { status: 502, headers: noStore })
    }
  }

  return new NextResponse(response.body, { headers })
}

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const asset = new URL(request.url).searchParams.get('asset')
  const access = await checkLessonAccess(id, { hlsOnly: asset !== null })

  if (!access.ok) {
    if (access.status === 404) {
      return videoNotFound(id, access.reason ?? 'lesson-unavailable')
    }
    return NextResponse.json({ error: access.error }, { status: access.status, headers: noStore })
  }

  const { lesson } = access
  if (!isVideoReady(lesson)) {
    return videoNotFound(id, 'required provider video ID or hlsPath is missing')
  }

  if (isFreeProvider(lesson.provider)) {
    const youtubeId = lesson.youtubeId
    if (!youtubeId) return videoNotFound(id, 'youtubeId is missing')
    return NextResponse.json(
      { type: 'iframe', url: `https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?rel=0` },
      { headers: noStore },
    )
  }

  if (isHlsProvider(lesson.provider)) {
    const hlsPath = lesson.hlsPath?.trim()
    if (!hlsPath || !lesson.hlsKey || !/^[0-9a-fA-F]{32}$/.test(lesson.hlsKey)) {
      return videoNotFound(id, 'hlsPath or encryption key is missing or invalid')
    }

    if (asset !== null) {
      if (lesson.provider !== 'b2') {
        return videoNotFound(id, 'asset proxy is only available for B2 playback')
      }
      return serveB2Asset(id, hlsPath, asset)
    }

    if (lesson.provider === 'b2') {
      if (hasB2PlaybackCredentials()) {
        try {
          await authorizeB2Playback()
        } catch (error) {
          return b2FailureResponse(id, error, 'authorization')
        }
        return NextResponse.json(
          { type: 'hls', url: b2ProxyUrl(id, hlsPath) },
          { headers: noStore },
        )
      }

      const publicBaseUrl = hlsBaseUrl(lesson.provider)
      if (publicBaseUrl) {
        const encodedPath = hlsPath.split('/').map((segment) => encodeURIComponent(segment)).join('/')
        return NextResponse.json({ type: 'hls', url: `${publicBaseUrl}/${encodedPath}` }, { headers: noStore })
      }

      const missingVariables = getMissingB2PlaybackVariables()
      return b2FailureResponse(
        id,
        new B2PlaybackError(
          `B2 playback requires B2_PUBLIC_URL or all private playback variables. Missing: ${missingVariables.join(', ')}.`,
          'configuration',
          503,
          'B2_PLAYBACK_CONFIG_MISSING',
        ),
        'configuration',
      )
    }

    const baseUrl = hlsBaseUrl(lesson.provider)
    if (!baseUrl) {
      return videoNotFound(id, 'R2_PUBLIC_URL is not configured')
    }
    return NextResponse.json({ type: 'hls', url: `${baseUrl}/${hlsPath}` }, { headers: noStore })
  }

  if (lesson.bunnyVideoId && BUNNY_VIDEO_ID_REGEX.test(lesson.bunnyVideoId)) {
    const libraryId = process.env.BUNNY_LIBRARY_ID
    const tokenKey = process.env.BUNNY_TOKEN_KEY
    if (!libraryId || !/^\d+$/.test(libraryId) || !tokenKey) {
      return videoNotFound(id, 'Bunny playback credentials are missing or invalid')
    }

    const expires = Math.floor(Date.now() / 1000) + 3 * 60 * 60
    const token = createHash('sha256')
      .update(`${tokenKey}${lesson.bunnyVideoId}${expires}`)
      .digest('hex')
    return NextResponse.json(
      {
        type: 'iframe',
        url: `https://iframe.mediadelivery.net/embed/${libraryId}/${lesson.bunnyVideoId}?token=${token}&expires=${expires}`,
      },
      { headers: noStore },
    )
  }

  return videoNotFound(id, 'required provider video ID is missing or invalid')
}
