import { createHash } from 'node:crypto'
import { Prisma, UserRole } from '@prisma/client'
import { hash } from 'bcryptjs'
import { z } from 'zod'
import { authJson, getConfiguredAppUrl, isSameOriginJsonRequest } from '@/lib/auth-request'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import { prisma } from '@/lib/prisma'

const requestSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  password: z.string().min(8).max(128).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
  confirmPassword: z.string().min(1).max(128),
}).strict().refine((value) => value.password === value.confirmPassword)

const oneHour = 60 * 60 * 1000

export async function POST(request: Request) {
  const appUrl = getConfiguredAppUrl()
  if (!appUrl) return authJson({ error: 'Password reset is temporarily unavailable.' }, 500)
  if (!isSameOriginJsonRequest(request, appUrl)) {
    return authJson({ error: 'Invalid request origin or content type.' }, 403)
  }

  try {
    const allowed = await consumeAuthRateLimit({
      action: 'reset-password-ip',
      key: getClientIp(request),
      limit: 10,
      windowMs: oneHour,
    })
    if (!allowed) return authJson({ error: 'Too many attempts. Please try again later.' }, 429)
  } catch {
    console.error('Password reset rate limit failed.')
    return authJson({ error: 'Could not reset password. Please try again.' }, 500)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return authJson({ error: 'Invalid request body.' }, 400)
  }

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) {
    return authJson({ error: 'Enter matching passwords with at least 8 characters and no more than 72 UTF-8 bytes.' }, 400)
  }

  const tokenHash = createHash('sha256').update(parsed.data.token).digest('hex')
  const passwordHash = await hash(parsed.data.password, 12)
  const now = new Date()

  try {
    const reset = await prisma.$transaction(async (transaction) => {
      const token = await transaction.passwordResetToken.findUnique({
        where: { tokenHash },
        select: { id: true, userId: true },
      })
      if (!token) return false

      const consumed = await transaction.passwordResetToken.updateMany({
        where: { id: token.id, usedAt: null, expiresAt: { gt: now } },
        data: { usedAt: now },
      })
      if (consumed.count !== 1) return false

      const updated = await transaction.user.updateMany({
        where: { id: token.userId, role: UserRole.student, active: true },
        data: { passwordHash, passwordChangedAt: now },
      })
      if (updated.count !== 1) return false

      await transaction.passwordResetToken.updateMany({
        where: { userId: token.userId, usedAt: null },
        data: { usedAt: now },
      })
      await transaction.passwordResetOtp.updateMany({
        where: { userId: token.userId, usedAt: null },
        data: { usedAt: now },
      })
      return true
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (!reset) return authJson({ error: 'This reset link is invalid or expired.' }, 400)
    return authJson({ success: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return authJson({ error: 'This reset link is invalid or expired.' }, 400)
    }
    console.error('Password reset operation failed.')
    return authJson({ error: 'Could not reset password. Please try again.' }, 500)
  }
}
