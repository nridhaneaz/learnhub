import { Prisma } from '@prisma/client'
import { after } from 'next/server'
import { z } from 'zod'
import { authJson, getConfiguredAppUrl, isSameOriginJsonRequest } from '@/lib/auth-request'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import { createEmailVerificationToken, emailVerificationLinkLifetimeMs } from '@/lib/email-verification'
import { sendEmailVerificationLink } from '@/lib/mail'
import { prisma } from '@/lib/prisma'

const requestSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
}).strict()

const oneHour = 60 * 60 * 1000
const genericMessage = 'If an unverified LearnHub account exists for that email, a new verification link will be sent.'

export async function POST(request: Request) {
  const appUrl = getConfiguredAppUrl()
  if (!appUrl) return authJson({ error: 'Email verification is temporarily unavailable.' }, 500)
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
  if (!parsed.success) return authJson({ error: 'Enter a valid email address.' }, 400)

  try {
    const [emailAllowed, ipAllowed] = await Promise.all([
      consumeAuthRateLimit({
        action: 'resend-verification-email',
        key: parsed.data.email,
        limit: 3,
        windowMs: oneHour,
      }),
      consumeAuthRateLimit({
        action: 'resend-verification-ip',
        key: getClientIp(request),
        limit: 10,
        windowMs: oneHour,
      }),
    ])
    if (!emailAllowed || !ipAllowed) return authJson({ message: genericMessage })

    const { token, tokenHash } = createEmailVerificationToken()
    const now = new Date()
    const pending = await prisma.$transaction(async (transaction) => {
      const existingUser = await transaction.user.findUnique({
        where: { email: parsed.data.email },
        select: { id: true },
      })
      if (existingUser) return null

      const registration = await transaction.pendingRegistration.findUnique({
        where: { email: parsed.data.email },
        select: { id: true, email: true, name: true },
      })
      if (!registration) return null

      const updated = await transaction.pendingRegistration.updateMany({
        where: { id: registration.id },
        data: {
          verificationTokenHash: tokenHash,
          expiresAt: new Date(now.getTime() + emailVerificationLinkLifetimeMs),
        },
      })
      return updated.count === 1 ? registration : null
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (pending) {
      const verificationUrl = new URL('/verify-email', appUrl)
      verificationUrl.searchParams.set('token', token)
      after(() => sendEmailVerificationLink(pending.email, pending.name, verificationUrl.toString()).then((delivery) => {
        if (!delivery.ok) console.error('Resent email verification delivery failed.')
      }, () => {
        console.error('Resent email verification delivery failed.')
      }))
    }

    return authJson({ message: genericMessage })
  } catch {
    console.error('Resend email verification request failed.')
    return authJson({ error: 'Could not process the verification request. Please try again.' }, 500)
  }
}
