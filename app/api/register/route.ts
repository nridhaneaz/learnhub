import { Prisma } from '@prisma/client'
import { hash } from 'bcryptjs'
import { after } from 'next/server'
import { z } from 'zod'
import { authJson, getConfiguredAppUrl, isSameOriginJsonRequest } from '@/lib/auth-request'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import { createEmailVerificationToken, emailVerificationLinkLifetimeMs } from '@/lib/email-verification'
import { sendEmailVerificationLink } from '@/lib/mail'
import { prisma } from '@/lib/prisma'

const registrationSchema = z.object({
  name: z.string().trim().min(1).max(100),
  phone: z.string().trim().min(7).max(24)
    .regex(/^\+?[0-9][0-9\s().-]*$/, 'Enter a valid phone number.')
    .transform((value) => `${value.startsWith('+') ? '+' : ''}${value.replace(/\D/g, '')}`)
    .refine((value) => {
      const digitCount = value.replace(/\D/g, '').length
      return digitCount >= 7 && digitCount <= 15
    }, 'Enter a valid phone number.'),
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128).refine((value) => Buffer.byteLength(value, 'utf8') <= 72),
})

const oneHour = 60 * 60 * 1000

export async function POST(request: Request) {
  const appUrl = getConfiguredAppUrl()
  if (!appUrl) return authJson({ error: 'Registration is temporarily unavailable.' }, 500)
  if (!isSameOriginJsonRequest(request, appUrl)) {
    return authJson({ error: 'Invalid request origin or content type.' }, 403)
  }

  let body: unknown

  try {
    body = await request.json()
  } catch {
    return authJson({ error: 'Please submit a valid registration form.' }, 400)
  }

  const parsed = registrationSchema.safeParse(body)
  if (!parsed.success) {
    return authJson({ error: 'Enter a valid name, phone number, and email, and a password of at least 8 characters.' }, 400)
  }

  try {
    const clientIp = getClientIp(request)
    const [emailAllowed, ipAllowed] = await Promise.all([
      consumeAuthRateLimit({ action: 'registration-email', key: parsed.data.email, limit: 3, windowMs: oneHour }),
      consumeAuthRateLimit({ action: 'registration-ip', key: clientIp, limit: 10, windowMs: oneHour }),
    ])
    if (!emailAllowed || !ipAllowed) {
      return authJson({ error: 'Too many registration attempts. Please try again later.' }, 429)
    }

    const existingUser = await prisma.user.findUnique({
      where: { email: parsed.data.email },
      select: { id: true },
    })
    if (existingUser) {
      return authJson({ error: 'An account with that email already exists.' }, 409)
    }

    const passwordHash = await hash(parsed.data.password, 12)
    const { token, tokenHash: verificationTokenHash } = createEmailVerificationToken()
    const now = new Date()
    const expiresAt = new Date(now.getTime() + emailVerificationLinkLifetimeMs)

    await prisma.$transaction(async (transaction) => {
      const user = await transaction.user.findUnique({
        where: { email: parsed.data.email },
        select: { id: true },
      })
      if (user) throw new ExistingAccountError()

      await transaction.pendingRegistration.upsert({
        where: { email: parsed.data.email },
        create: {
          name: parsed.data.name,
          phone: parsed.data.phone,
          email: parsed.data.email,
          passwordHash,
          verificationTokenHash,
          expiresAt,
        },
        update: {
          name: parsed.data.name,
          phone: parsed.data.phone,
          passwordHash,
          verificationTokenHash,
          expiresAt,
          verificationReminderAttemptedAt: null,
          otpHash: null,
          otpSalt: null,
          otpExpiresAt: null,
          otpAttempts: 0,
          lastOtpSentAt: null,
          otpSendCount: 0,
        },
      })
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    const verificationUrl = new URL('/verify-email', appUrl)
    verificationUrl.searchParams.set('token', token)
    after(() => sendEmailVerificationLink(parsed.data.email, parsed.data.name, verificationUrl.toString()).then((delivery) => {
      if (!delivery.ok) console.error('Email verification delivery failed.')
    }, () => {
      console.error('Email verification delivery failed.')
    }))

    return authJson({ created: true }, 201)
  } catch (error) {
    if (error instanceof ExistingAccountError) {
      return authJson({ error: 'An account with that email already exists.' }, 409)
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return authJson({ error: 'An account with that email already exists.' }, 409)
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return authJson({ error: 'Registration changed while processing. Please try again.' }, 409)
    }
    console.error('Registration request failed.')
    return authJson({ error: 'We could not complete registration. Please try again.' }, 500)
  }
}

class ExistingAccountError extends Error {}
