export const VIDEO_PROVIDERS = ['youtube', 'bunny', 'r2', 'b2'] as const

export type VideoProvider = (typeof VIDEO_PROVIDERS)[number]

export type VideoReadinessInput = {
  youtubeId?: string | null
  bunnyVideoId?: string | null
  hlsPath?: string | null
}

export const VIDEO_PROVIDER_LABELS: Record<VideoProvider, string> = {
  youtube: 'YouTube',
  bunny: 'Bunny Stream',
  r2: 'Encrypted HLS (R2)',
  b2: 'Encrypted HLS (B2)',
}

export function isVideoProvider(provider: unknown): provider is VideoProvider {
  return typeof provider === 'string' && VIDEO_PROVIDERS.some((item) => item === provider)
}

export function isHlsProvider(provider: VideoProvider): provider is 'r2' | 'b2' {
  return provider === 'r2' || provider === 'b2'
}

export function isFreeProvider(provider: VideoProvider): provider is 'youtube' {
  return provider === 'youtube'
}

function isSet(value: string | null | undefined): boolean {
  return typeof value === 'string' && value.trim().length > 0
}

export function isVideoReady(lesson: {
  provider: VideoProvider
} & VideoReadinessInput): boolean {
  if (isFreeProvider(lesson.provider)) return isSet(lesson.youtubeId)
  if (isHlsProvider(lesson.provider)) return isSet(lesson.hlsPath)
  return isSet(lesson.bunnyVideoId)
}

export function getVideoReadiness(lesson: VideoReadinessInput): Record<VideoProvider, boolean> {
  const readiness = {} as Record<VideoProvider, boolean>
  for (const provider of VIDEO_PROVIDERS) {
    readiness[provider] = isVideoReady({ ...lesson, provider })
  }
  return readiness
}

export function hlsBaseUrl(provider: VideoProvider): string | null {
  const configuredUrl = provider === 'r2'
    ? process.env.R2_PUBLIC_URL
    : provider === 'b2'
      ? process.env.B2_PUBLIC_URL
      : null
  const baseUrl = configuredUrl?.trim().replace(/\/+$/, '')
  return baseUrl || null
}
