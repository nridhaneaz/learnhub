import { PrismaClient, UserRole } from '@prisma/client'
import { hash } from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  const email = process.env.ADMIN_EMAIL
  const password = process.env.ADMIN_PASSWORD

  if (!email || !password) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be set before seeding.')
  }

  const passwordHash = await hash(password, 12)
  await prisma.user.upsert({
    where: { email },
    update: { name: 'LearnHub Admin', passwordHash, role: UserRole.admin },
    create: { name: 'LearnHub Admin', email, passwordHash, role: UserRole.admin },
  })

}

main()
  .catch((error: unknown) => {
    console.error('Prisma seed failed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
