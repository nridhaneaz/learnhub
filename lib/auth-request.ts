import { NextResponse } from 'next/server'

export const authNoStoreHeaders = { 'Cache-Control': 'no-store' }

export function authJson(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status, headers: authNoStoreHeaders })
}

export function getConfiguredAppUrl() {
  const configuredUrl = process.env.AUTH_URL?.trim()
  if (!configuredUrl) return null

  try {
    const url = new URL(configuredUrl)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null
    return url
  } catch {
    return null
  }
}

export function isSameOriginJsonRequest(request: Request, appUrl: URL) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  if (contentType !== 'application/json') return false

  const origin = request.headers.get('origin')
  if (!origin) return false

  try {
    return new URL(origin).origin === appUrl.origin
  } catch {
    return false
  }
}
