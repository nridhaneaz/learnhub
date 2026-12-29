'use client'

import { Copy } from 'lucide-react'
import { toast } from 'sonner'

export function AdminHlsVideoInfo({ lessonId, videoReady }: { lessonId: string; videoReady: boolean }) {
  const copyLessonId = async () => {
    try {
      await navigator.clipboard.writeText(lessonId)
      toast.success('Lesson ID copied.')
    } catch {
      toast.error('Could not copy the lesson ID.')
    }
  }

  return (
    <div>
      <span className="status-pill">{videoReady ? 'Video ready' : 'No video yet'}</span>
      <p><code>{lessonId}</code><button className="more-button" type="button" aria-label="Copy lesson ID" title="Copy lesson ID" onClick={() => void copyLessonId()}><Copy /></button></p>
      <small>Name your video file {'<lessonId>.mp4'} and run <code>node --env-file=.env.encode scripts/encode-upload.mjs</code>: default = R2, add <code>--b2</code> for Backblaze, or <code>--local</code> for a local test.</small>
    </div>
  )
}
