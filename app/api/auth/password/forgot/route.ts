import { randomBytes, randomInt } from 'node:crypto'
import { after } from 'next/server'
import { z } from 'zod'
import { sendPasswordResetOtpEmail } from '@/lib/mail'
import { prisma } from '@/lib/prisma'
import { authJson, getConfiguredAppUrl, isSameOriginJsonRequest } from '@/lib/auth-request'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import { hashPasswordResetOtp } from '@/lib/password-reset-otp'

const requestSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
}).strict()

const genericMessage = 'If that email belongs to a student account, a 6-digit password reset code is on its way.'
const oneHour = 60 * 60 * 1000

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
  if (!parsed.success) return authJson({ error: 'Enter a valid email address.' }, 400)

  try {
    const clientIp = getClientIp(request)
    const [emailAllowed, ipAllowed] = await Promise.all([
      consumeAuthRateLimit({ action: 'forgot-password-email', key: parsed.data.email, limit: 3, windowMs: oneHour }),
      consumeAuthRateLimit({ action: 'forgot-password-ip', key: clientIp, limit: 10, windowMs: oneHour }),
    ])
    if (!emailAllowed || !ipAllowed) return authJson({ message: genericMessage })

    const user = await prisma.user.findFirst({
      where: { email: parsed.data.email, role: 'student', active: true },
      select: { id: true, email: true, name: true },
    })

    if (user) {
      const otp = randomInt(0, 1_000_000).toString().padStart(6, '0')
      const salt = randomBytes(16).toString('hex')
      const otpHash = hashPasswordResetOtp(user.id, salt, otp)
      const now = new Date()

      await prisma.$transaction(async (transaction) => {
        await transaction.passwordResetToken.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        })
        await transaction.passwordResetOtp.updateMany({
          where: { userId: user.id, usedAt: null },
          data: { usedAt: now },
        })
        await transaction.passwordResetOtp.create({
          data: {
            userId: user.id,
            otpHash,
            salt,
            expiresAt: new Date(now.getTime() + 5 * 60 * 1000),
          },
        })
      })

      after(() => sendPasswordResetOtpEmail(user.email, user.name, otp).then((delivery) => {
        if (!delivery.ok) console.error('Password reset email delivery failed.')
      }, () => {
        console.error('Password reset email delivery failed.')
      }))
    }

    return authJson({ message: genericMessage })
  } catch {
    console.error('Forgot password request failed.')
    return authJson({ error: 'Could not process the password reset request.' }, 500)
  }
}
