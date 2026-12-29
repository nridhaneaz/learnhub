'use client'

import { useEffect, useRef, useState } from 'react'
import Hls from 'hls.js'

type Props = {
  src: string
  onEnded?: () => void
}

export default function HlsPlayer({ src, onEnded }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const video = videoRef.current
    if (!video) return

    setError(null)
    let hls: Hls | null = null

    if (Hls.isSupported()) {
      hls = new Hls()
      hls.loadSource(src)
      hls.attachMedia(video)

      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (!data.fatal) return

        if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
          hls?.recoverMediaError()
          return
        }

        setError(
          data.details === Hls.ErrorDetails.KEY_LOAD_ERROR
            ? 'You do not have access to this video. Log in again or contact support.'
            : 'The video could not be loaded. Try again or contact support.',
        )
        hls?.destroy()
      })
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src
    } else {
      setError('This browser cannot play the video. Try Chrome, Edge, Firefox or Safari.')
    }

    return () => {
      hls?.destroy()
    }
  }, [src])

  if (error) {
    return (
      <div
        role="alert"
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '1rem',
          textAlign: 'center',
          background: '#000',
          color: '#fff',
        }}
      >
        {error}
      </div>
    )
  }

  return (
    <video
      ref={videoRef}
      controls
      playsInline
      controlsList="nodownload"
      onContextMenu={(event) => event.preventDefault()}
      onEnded={onEnded}
      style={{ width: '100%', height: '100%', background: '#000' }}
    />
  )
}
