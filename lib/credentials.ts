import { UserRole } from '@prisma/client'
import { compare } from 'bcryptjs'
import { CredentialsSignin } from 'next-auth'
import { z } from 'zod'
import { prisma } from '@/lib/prisma'

class EmailVerificationRequired extends CredentialsSignin {
  code = 'email_not_verified'
}

const credentialsSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  password: z.string().min(8).max(128),
})

const dummyPasswordHash = '$2b$12$TWii7MPCwkwQJwDf9BjFt.tyISkKJi3DRxc5X9V9aGwS6Nlj6a4RW'

async function delayFailedLogin() {
  await new Promise((resolve) => setTimeout(resolve, 750))
}

export async function authorizeCredentials(credentials: Partial<Record<string, unknown>>, allowedRole: UserRole) {
  const parsed = credentialsSchema.safeParse(credentials)
  if (!parsed.success) {
    await delayFailedLogin()
    return null
  }

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: { id: true, name: true, email: true, passwordHash: true, role: true, active: true },
  })
  const pendingRegistration = !user && allowedRole === UserRole.student
    ? await prisma.pendingRegistration.findUnique({
      where: { email: parsed.data.email },
      select: { passwordHash: true },
    })
    : null
  const passwordMatches = await compare(
    parsed.data.password,
    user?.passwordHash ?? pendingRegistration?.passwordHash ?? dummyPasswordHash,
  )

  if (!user && pendingRegistration && passwordMatches && allowedRole === UserRole.student) {
    throw new EmailVerificationRequired()
  }

  if (!user || !user.active || user.role !== allowedRole || !passwordMatches) {
    await delayFailedLogin()
    return null
  }

  return { id: user.id, name: user.name, email: user.email, role: user.role }
}
