import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const progressSchema = z.object({ lessonId: z.string().min(1).max(64) })

export async function POST(request: Request) {
  const user = await getCurrentDatabaseUser()
  if (!user || !user.active || user.role !== 'student') {
    return NextResponse.json({ error: 'Sign in as a student to save progress.' }, { status: 401 })
  }

  const origin = request.headers.get('origin')
  if (origin && new URL(origin).host !== new URL(request.url).host) {
    return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  const parsed = progressSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Select a valid lesson.' }, { status: 400 })

  const lesson = await prisma.lesson.findFirst({
    where: {
      id: parsed.data.lessonId,
      course: { enrollments: { some: { userId: user.id } } },
    },
    select: { id: true, courseId: true, course: { select: { price: true } } },
  })
  if (!lesson) return NextResponse.json({ error: 'Lesson not found in your enrolled courses.' }, { status: 404 })
  if (lesson.course.price > 0) {
    const verifiedPayment = await prisma.payment.findFirst({
      where: { userId: user.id, courseId: lesson.courseId, status: 'completed' },
      select: { id: true },
    })
    if (!verifiedPayment) return NextResponse.json({ error: 'Payment must be verified before saving course progress.' }, { status: 403 })
  }

  const progress = await prisma.lessonProgress.upsert({
    where: { userId_lessonId: { userId: user.id, lessonId: lesson.id } },
    update: { completedAt: new Date() },
    create: { userId: user.id, lessonId: lesson.id },
    select: { completedAt: true },
  })
  return NextResponse.json({ completedAt: progress.completedAt.toISOString() })
}
