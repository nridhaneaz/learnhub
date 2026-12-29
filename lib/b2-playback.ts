type B2Authorization = {
  authorizationToken: string
  downloadUrl: string
  expiresAt: number
}

type B2AuthorizeResponse = {
  authorizationToken?: string
  downloadUrl?: string
  apiInfo?: {
    storageApi?: {
      downloadUrl?: string
    }
  }
}

export type B2PlaybackFailureStage = 'configuration' | 'authorization' | 'download'

export class B2PlaybackError extends Error {
  constructor(
    message: string,
    readonly stage: B2PlaybackFailureStage,
    readonly httpStatus: number,
    readonly code: string,
  ) {
    super(message)
    this.name = 'B2PlaybackError'
  }
}

const B2_AUTHORIZATION_CACHE_MS = 23 * 60 * 60 * 1000
let cachedAuthorization: B2Authorization | null = null
let pendingAuthorization: Promise<B2Authorization> | null = null

export function getMissingB2PlaybackVariables(): string[] {
  return (['B2_KEY_ID', 'B2_APPLICATION_KEY', 'B2_BUCKET'] as const)
    .filter((name) => !process.env[name]?.trim())
}

export function hasB2PlaybackCredentials(): boolean {
  return getMissingB2PlaybackVariables().length === 0
}

function sanitizeB2Message(message: string): string {
  let safeMessage = message
  const secrets = [
    process.env.B2_KEY_ID,
    process.env.B2_APPLICATION_KEY,
    cachedAuthorization?.authorizationToken,
  ]
  if (process.env.B2_KEY_ID && process.env.B2_APPLICATION_KEY) {
    const basicAuthorization = Buffer.from(
      `${process.env.B2_KEY_ID}:${process.env.B2_APPLICATION_KEY}`,
    ).toString('base64')
    secrets.push(basicAuthorization, `Basic ${basicAuthorization}`)
  }
  for (const secret of secrets) {
    if (secret) safeMessage = safeMessage.split(secret).join('[redacted]')
  }
  return safeMessage
}

async function b2ResponseError(
  stage: B2PlaybackFailureStage,
  response: Response,
): Promise<B2PlaybackError> {
  let body: { code?: unknown; message?: unknown } = {}
  try {
    body = await response.json() as typeof body
  } catch {
    // Use the status-based message below when the API did not return JSON.
  }

  const code = typeof body.code === 'string' ? body.code : `HTTP_${response.status}`
  let message = typeof body.message === 'string' && body.message.trim()
    ? body.message
    : `B2 ${stage} request failed with HTTP ${response.status}.`

  if (stage === 'authorization' && response.status === 401) {
    message = 'B2 account authorization was rejected (401). Verify B2_KEY_ID and B2_APPLICATION_KEY.'
  } else if (stage === 'download' && response.status === 401) {
    message = 'B2 rejected the download authorization (401). Verify the key has readFiles access to this bucket.'
  } else if (stage === 'download' && response.status === 403) {
    message = 'B2 denied file download (403). Verify the key has readFiles access to this bucket.'
  }

  return new B2PlaybackError(
    sanitizeB2Message(message),
    stage,
    response.status === 404 ? 404 : 502,
    sanitizeB2Message(code),
  )
}

async function requestB2Authorization(): Promise<B2Authorization> {
  const missingVariables = getMissingB2PlaybackVariables()
  if (missingVariables.length) {
    throw new B2PlaybackError(
      `Missing required B2 playback environment variables: ${missingVariables.join(', ')}.`,
      'configuration',
      503,
      'B2_PLAYBACK_CONFIG_MISSING',
    )
  }

  const apiBase = (process.env.B2_API_BASE?.trim() || 'https://api.backblazeb2.com').replace(/\/+$/, '')
  const credentials = Buffer.from(
    `${process.env.B2_KEY_ID}:${process.env.B2_APPLICATION_KEY}`,
  ).toString('base64')
  let response: Response
  try {
    response = await fetch(`${apiBase}/b2api/v3/b2_authorize_account`, {
      headers: { Authorization: `Basic ${credentials}` },
      cache: 'no-store',
    })
  } catch {
    throw new B2PlaybackError(
      'Could not connect to the B2 account authorization service.',
      'authorization',
      502,
      'B2_AUTHORIZATION_NETWORK_ERROR',
    )
  }
  if (!response.ok) throw await b2ResponseError('authorization', response)

  let result: B2AuthorizeResponse
  try {
    result = await response.json() as B2AuthorizeResponse
  } catch {
    throw new B2PlaybackError(
      'B2 account authorization returned an invalid response.',
      'authorization',
      502,
      'B2_AUTHORIZATION_INVALID_RESPONSE',
    )
  }
  const authorizationToken = result.authorizationToken
  const downloadUrl = result.apiInfo?.storageApi?.downloadUrl || result.downloadUrl
  if (!authorizationToken || !downloadUrl) {
    throw new B2PlaybackError(
      'B2 account authorization response is missing its token or download URL.',
      'authorization',
      502,
      'B2_AUTHORIZATION_INVALID_RESPONSE',
    )
  }

  return {
    authorizationToken,
    downloadUrl: downloadUrl.replace(/\/+$/, ''),
    expiresAt: Date.now() + B2_AUTHORIZATION_CACHE_MS,
  }
}

async function getB2Authorization(forceRefresh = false): Promise<B2Authorization> {
  if (forceRefresh) cachedAuthorization = null
  if (!forceRefresh && cachedAuthorization && cachedAuthorization.expiresAt > Date.now()) {
    return cachedAuthorization
  }
  if (pendingAuthorization) return pendingAuthorization

  const pending = requestB2Authorization()
  pendingAuthorization = pending
  try {
    cachedAuthorization = await pending
    return cachedAuthorization
  } finally {
    if (pendingAuthorization === pending) pendingAuthorization = null
  }
}

export async function authorizeB2Playback(): Promise<void> {
  await getB2Authorization()
}

function encodeB2FileName(fileName: string): string {
  return fileName.split('/').map((segment) => encodeURIComponent(segment)).join('/')
}

export async function downloadB2Object(fileName: string): Promise<Response> {
  const bucketName = process.env.B2_BUCKET
  if (!bucketName?.trim()) {
    throw new B2PlaybackError(
      'Missing required B2 playback environment variable: B2_BUCKET.',
      'configuration',
      503,
      'B2_PLAYBACK_CONFIG_MISSING',
    )
  }

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const authorization = await getB2Authorization(attempt > 0)
    let response: Response
    try {
      response = await fetch(
        `${authorization.downloadUrl}/file/${encodeURIComponent(bucketName)}/${encodeB2FileName(fileName)}`,
        {
          headers: { Authorization: authorization.authorizationToken },
          cache: 'no-store',
        },
      )
    } catch {
      throw new B2PlaybackError(
        'Could not connect to the B2 file download service.',
        'download',
        502,
        'B2_DOWNLOAD_NETWORK_ERROR',
      )
    }
    if (response.status === 401 && attempt === 0) continue
    if (!response.ok) throw await b2ResponseError('download', response)
    return response
  }

  throw new B2PlaybackError(
    'B2 download authorization expired after being refreshed.',
    'download',
    502,
    'B2_DOWNLOAD_AUTHORIZATION_EXPIRED',
  )
}
