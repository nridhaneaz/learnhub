import 'server-only'

import { createHmac } from 'node:crypto'

export function hashPasswordResetOtp(userId: string, salt: string, otp: string) {
  const secret = process.env.AUTH_SECRET
  if (!secret) throw new Error('AUTH_SECRET is required for password reset OTPs.')
  return createHmac('sha256', secret).update(`${userId}\0${salt}\0${otp}`).digest('hex')
}
