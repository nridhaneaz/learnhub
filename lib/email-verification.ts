import 'server-only'

import { createHash, randomBytes } from 'node:crypto'

export const emailVerificationLinkLifetimeMs = 24 * 60 * 60 * 1000

export function createEmailVerificationToken() {
  const token = randomBytes(32).toString('base64url')
  return {
    token,
    tokenHash: hashEmailVerificationToken(token),
  }
}

export function hashEmailVerificationToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}
