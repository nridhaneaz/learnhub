import { NextResponse } from 'next/server'
import { hasB2PlaybackCredentials } from '@/lib/b2-playback'
import { checkLessonAccess } from '@/lib/lesson-access'
import { hlsBaseUrl, isHlsProvider, isVideoReady } from '@/lib/video-providers'

export const dynamic = 'force-dynamic'

const noStore = { 'Cache-Control': 'no-store' }

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const access = await checkLessonAccess(id, { hlsOnly: true })

  if (!access.ok) {
    if (access.status === 404) {
      console.warn('[lesson-key] Returning 404 for unavailable lesson key.', {
        lessonId: id,
        reason: access.reason,
      })
    }
    return new NextResponse(access.error, {
      status: access.status,
      headers: noStore,
    })
  }

  const { lesson } = access
  const storageConfigured = lesson.provider === 'b2'
    ? hasB2PlaybackCredentials() || Boolean(hlsBaseUrl('b2'))
    : Boolean(hlsBaseUrl(lesson.provider))
  if (
    !isHlsProvider(lesson.provider) ||
    !isVideoReady(lesson) ||
    !storageConfigured ||
    !lesson.hlsKey ||
    !/^[0-9a-fA-F]{32}$/.test(lesson.hlsKey)
  ) {
    console.warn('[lesson-key] Returning 404 because HLS key data is missing or invalid.', {
      lessonId: id,
      provider: lesson.provider,
      hasHlsPath: Boolean(lesson.hlsPath),
      hasHlsKey: Boolean(lesson.hlsKey),
    })
    return NextResponse.json({ error: 'Video not ready' }, { status: 404, headers: noStore })
  }

  const keyBytes = new Uint8Array(Buffer.from(lesson.hlsKey, 'hex'))
  return new NextResponse(keyBytes, {
    status: 200,
    headers: {
      'Content-Type': 'application/octet-stream',
      ...noStore,
    },
  })
}
