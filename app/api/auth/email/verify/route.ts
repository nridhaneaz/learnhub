import { Prisma, UserRole } from '@prisma/client'
import { z } from 'zod'
import { authJson, getConfiguredAppUrl, isSameOriginJsonRequest } from '@/lib/auth-request'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import { hashEmailVerificationToken } from '@/lib/email-verification'
import { prisma } from '@/lib/prisma'

const requestSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
}).strict()

const oneHour = 60 * 60 * 1000

export async function POST(request: Request) {
  const appUrl = getConfiguredAppUrl()
  if (!appUrl) return authJson({ error: 'Email verification is temporarily unavailable.' }, 500)
  if (!isSameOriginJsonRequest(request, appUrl)) {
    return authJson({ error: 'Invalid request origin or content type.' }, 403)
  }

  try {
    const allowed = await consumeAuthRateLimit({
      action: 'verify-email-ip',
      key: getClientIp(request),
      limit: 10,
      windowMs: oneHour,
    })
    if (!allowed) return authJson({ error: 'Too many verification attempts. Please try again later.' }, 429)
  } catch {
    console.error('Email verification rate limit failed.')
    return authJson({ error: 'Could not verify this email. Please try again.' }, 500)
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return authJson({ error: 'Invalid verification request.' }, 400)
  }

  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return authJson({ error: 'This verification link is invalid or expired.' }, 400)

  const verificationTokenHash = hashEmailVerificationToken(parsed.data.token)
  const now = new Date()

  try {
    const verified = await prisma.$transaction(async (transaction) => {
      const pending = await transaction.pendingRegistration.findUnique({
        where: { verificationTokenHash },
        select: { id: true, name: true, email: true, phone: true, passwordHash: true },
      })
      if (!pending) return false

      const consumed = await transaction.pendingRegistration.deleteMany({
        where: { id: pending.id, verificationTokenHash, expiresAt: { gt: now } },
      })
      if (consumed.count !== 1) return false

      await transaction.user.create({
        data: {
          name: pending.name,
          email: pending.email,
          phone: pending.phone,
          passwordHash: pending.passwordHash,
          emailVerified: now,
          role: UserRole.student,
        },
        select: { id: true },
      })
      return true
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (!verified) return authJson({ error: 'This verification link is invalid or expired. Please register again.' }, 400)
    return authJson({ verified: true })
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError
      && ['P2002', 'P2034'].includes(error.code)
    ) {
      return authJson({ error: 'This verification link is invalid or expired. Please register again.' }, 400)
    }
    console.error('Email verification failed.')
    return authJson({ error: 'Could not verify this email. Please try again.' }, 500)
  }
}
