'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import type { PublicLesson } from './data'
import HlsPlayer from './hls-player'

type VideoState =
  | { status: 'loading' }
  | { status: 'iframe' | 'hls'; url: string }
  | { status: 'login' }
  | { status: 'locked' }
  | { status: 'error'; message?: string }

function supportLink(contact: string) {
  return /^https?:\/\//i.test(contact) ? contact : `mailto:${contact}`
}

export function LessonVideo({ lesson, courseSlug, onEnded }: {
  lesson: PublicLesson | undefined
  courseSlug: string
  onEnded: () => void
}) {
  const [video, setVideo] = useState<VideoState>({ status: 'loading' })

  useEffect(() => {
    if (!lesson) {
      setVideo({ status: 'error' })
      return
    }

    const controller = new AbortController()
    setVideo({ status: 'loading' })

    fetch(`/api/lessons/${encodeURIComponent(lesson.id)}/video`, {
      cache: 'no-store',
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.status === 401) {
          setVideo({ status: 'login' })
          return
        }
        if (response.status === 403) {
          setVideo({ status: 'locked' })
          return
        }
        if (!response.ok) {
          const result: unknown = await response.json()
          const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
            ? result.error
            : 'This video is unavailable.'
          setVideo({ status: 'error', message })
          return
        }

        const result: unknown = await response.json()
        if (
          result &&
          typeof result === 'object' &&
          'url' in result &&
          typeof result.url === 'string' &&
          'type' in result &&
          (result.type === 'iframe' || result.type === 'hls')
        ) {
          setVideo({ status: result.type, url: result.url })
          return
        }
        setVideo({ status: 'error' })
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === 'AbortError') return
        setVideo({ status: 'error' })
      })

    return () => controller.abort()
  }, [lesson?.id])

  const supportContact = process.env.NEXT_PUBLIC_SUPPORT_CONTACT?.trim()
  const classroomPath = `/classroom/${courseSlug}`

  return (
    <>
      {video.status === 'loading' && <div className="video-center"><span>Loading video…</span></div>}
      {video.status === 'iframe' && (
        <iframe
          title={lesson?.title ?? 'Course lesson'}
          src={video.url}
          allow="autoplay; fullscreen; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
        />
      )}
      {video.status === 'hls' && (
        <div style={{ position: 'absolute', inset: 0 }}>
          <HlsPlayer src={video.url} onEnded={onEnded} />
        </div>
      )}
      {video.status === 'login' && (
        <div className="video-center" role="alert">
          <span>Please log in to watch this lesson.</span>
          <Link className="button button-primary" href={`/login?callbackUrl=${encodeURIComponent(classroomPath)}`}>Log in</Link>
        </div>
      )}
      {video.status === 'locked' && <div className="video-center" role="alert"><span>Enroll to unlock this lesson.</span></div>}
      {video.status === 'error' && (
        <div className="video-center" role="alert">
          <span>
            {video.message ?? 'This video is unavailable.'}
            {supportContact ? <> Please contact <a href={supportLink(supportContact)}>{supportContact}</a>.</> : ' Please contact LearnHub support.'}
          </span>
        </div>
      )}
    </>
  )
}
