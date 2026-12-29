import { timingSafeEqual } from 'node:crypto'
import { authJson, getConfiguredAppUrl } from '@/lib/auth-request'
import { createEmailVerificationToken, emailVerificationLinkLifetimeMs } from '@/lib/email-verification'
import { sendEmailVerificationLink } from '@/lib/mail'
import { prisma } from '@/lib/prisma'

const batchSize = 20

function isAuthorized(request: Request, secret: string) {
  const authorization = request.headers.get('authorization')
  if (!authorization?.startsWith('Bearer ')) return false

  const supplied = Buffer.from(authorization.slice('Bearer '.length))
  const expected = Buffer.from(secret)
  return supplied.length === expected.length && timingSafeEqual(supplied, expected)
}

export async function POST(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret) return authJson({ error: 'Email reminder job is not configured.' }, 500)
  if (!isAuthorized(request, secret)) return authJson({ error: 'Unauthorized.' }, 401)

  const appUrl = getConfiguredAppUrl()
  if (!appUrl) return authJson({ error: 'Email verification is temporarily unavailable.' }, 500)

  try {
    const now = new Date()
    const dueRegistrations = await prisma.pendingRegistration.findMany({
      where: {
        expiresAt: { lte: now },
        verificationTokenHash: { not: null },
        verificationReminderAttemptedAt: null,
      },
      select: {
        id: true,
        email: true,
        name: true,
        expiresAt: true,
        verificationTokenHash: true,
      },
      orderBy: { expiresAt: 'asc' },
      take: batchSize,
    })

    let sent = 0
    let failed = 0

    for (const registration of dueRegistrations) {
      if (!registration.verificationTokenHash) continue

      const { token, tokenHash } = createEmailVerificationToken()
      const renewedExpiresAt = new Date(now.getTime() + emailVerificationLinkLifetimeMs)
      const claimed = await prisma.pendingRegistration.updateMany({
        where: {
          id: registration.id,
          verificationTokenHash: registration.verificationTokenHash,
          expiresAt: { lte: now },
          verificationReminderAttemptedAt: null,
        },
        data: {
          verificationTokenHash: tokenHash,
          expiresAt: renewedExpiresAt,
          verificationReminderAttemptedAt: now,
        },
      })
      if (claimed.count !== 1) continue

      const verificationUrl = new URL('/verify-email', appUrl)
      verificationUrl.searchParams.set('token', token)
      const delivery = await sendEmailVerificationLink(
        registration.email,
        registration.name,
        verificationUrl.toString(),
      )

      if (delivery.ok) {
        sent += 1
        continue
      }

      await prisma.pendingRegistration.updateMany({
        where: {
          id: registration.id,
          verificationTokenHash: tokenHash,
          verificationReminderAttemptedAt: now,
        },
        data: {
          verificationTokenHash: registration.verificationTokenHash,
          expiresAt: registration.expiresAt,
          verificationReminderAttemptedAt: null,
        },
      })
      failed += 1
      console.error('Automatic email verification reminder delivery failed.')
    }

    if (failed > 0) {
      return authJson({ error: 'Some verification reminders could not be sent.', sent, failed }, 500)
    }
    return authJson({ sent, failed })
  } catch {
    console.error('Automatic email verification reminder job failed.')
    return authJson({ error: 'Could not process verification reminders.' }, 500)
  }
}
