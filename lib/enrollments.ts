import { Prisma } from '@prisma/client'
import { prisma } from '@/lib/prisma'

export async function createEnrollment(userId: string, courseId: string) {
  const where = { userId_courseId: { userId, courseId } }
  const existing = await prisma.enrollment.findUnique({
    where,
    select: { id: true, userId: true, courseId: true, createdAt: true },
  })
  if (existing) return { enrollment: existing, created: false }

  try {
    const enrollment = await prisma.enrollment.create({
      data: { userId, courseId },
      select: { id: true, userId: true, courseId: true, createdAt: true },
    })
    return { enrollment, created: true }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      const enrollment = await prisma.enrollment.findUnique({
        where,
        select: { id: true, userId: true, courseId: true, createdAt: true },
      })
      if (enrollment) return { enrollment, created: false }
    }
    throw error
  }
}
