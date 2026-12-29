import { createHash, randomBytes, timingSafeEqual } from 'node:crypto'
import { Prisma, UserRole } from '@prisma/client'
import { z } from 'zod'
import { authJson, getConfiguredAppUrl, isSameOriginJsonRequest } from '@/lib/auth-request'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import { hashPasswordResetOtp } from '@/lib/password-reset-otp'
import { prisma } from '@/lib/prisma'

const requestSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  otp: z.string().regex(/^\d{6}$/),
}).strict()

const oneHour = 60 * 60 * 1000
const maxOtpAttempts = 5
const resetGrantLifetimeMs = 10 * 60 * 1000
const invalidCodeMessage = 'The code is invalid or expired. Request a new code and try again.'

export async function POST(request: Request) {
  const appUrl = getConfiguredAppUrl()
  if (!appUrl) return authJson({ error: 'Password reset is temporarily unavailable.' }, 500)
  if (!isSameOriginJsonRequest(request, appUrl)) {
    return authJson({ error: 'Invalid request origin or content type.' }, 403)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return authJson({ error: 'Invalid request body.' }, 400)
  }

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return authJson({ error: 'Enter a valid 6-digit code.' }, 400)

  try {
    const clientIp = getClientIp(request)
    const [ipAllowed, emailAllowed] = await Promise.all([
      consumeAuthRateLimit({ action: 'reset-password-ip', key: clientIp, limit: 10, windowMs: oneHour }),
      consumeAuthRateLimit({ action: 'reset-password-otp-email', key: parsed.data.email, limit: 10, windowMs: oneHour }),
    ])
    if (!ipAllowed || !emailAllowed) {
      return authJson({ error: 'Too many attempts. Please request a new code later.' }, 429)
    }

    const user = await prisma.user.findFirst({
      where: { email: parsed.data.email, role: UserRole.student, active: true },
      select: { id: true },
    })
    if (!user) return authJson({ error: invalidCodeMessage }, 400)

    const now = new Date()
    const otpRecord = await prisma.passwordResetOtp.findFirst({
      where: {
        userId: user.id,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: maxOtpAttempts },
      },
      orderBy: { createdAt: 'desc' },
      select: { id: true, otpHash: true, salt: true },
    })
    if (!otpRecord) return authJson({ error: invalidCodeMessage }, 400)

    const attempted = await prisma.passwordResetOtp.updateMany({
      where: {
        id: otpRecord.id,
        usedAt: null,
        expiresAt: { gt: now },
        attempts: { lt: maxOtpAttempts },
      },
      data: { attempts: { increment: 1 } },
    })
    if (attempted.count !== 1) return authJson({ error: invalidCodeMessage }, 400)

    const expectedHash = hashPasswordResetOtp(user.id, otpRecord.salt, parsed.data.otp)
    const submittedHash = Buffer.from(expectedHash, 'hex')
    const storedHash = Buffer.from(otpRecord.otpHash, 'hex')
    if (!timingSafeEqual(submittedHash, storedHash)) {
      return authJson({ error: invalidCodeMessage }, 400)
    }

    const resetGrant = randomBytes(32).toString('base64url')
    const resetGrantHash = createHash('sha256').update(resetGrant).digest('hex')
    const verifiedAt = new Date()
    const verified = await prisma.$transaction(async (transaction) => {
      const activeUser = await transaction.user.findFirst({
        where: { id: user.id, role: UserRole.student, active: true },
        select: { id: true },
      })
      if (!activeUser) return false

      const consumed = await transaction.passwordResetOtp.updateMany({
        where: {
          id: otpRecord.id,
          userId: user.id,
          usedAt: null,
          expiresAt: { gt: verifiedAt },
          attempts: { lte: maxOtpAttempts },
        },
        data: { usedAt: verifiedAt },
      })
      if (consumed.count !== 1) return false

      await transaction.passwordResetOtp.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: verifiedAt },
      })
      await transaction.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: verifiedAt },
      })
      await transaction.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: resetGrantHash,
          expiresAt: new Date(verifiedAt.getTime() + resetGrantLifetimeMs),
        },
      })
      return true
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (!verified) return authJson({ error: invalidCodeMessage }, 400)
    return authJson({ verified: true, resetToken: resetGrant })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return authJson({ error: invalidCodeMessage }, 400)
    }
    console.error('Password reset OTP operation failed.')
    return authJson({ error: 'Could not reset password. Please try again.' }, 500)
  }
}
