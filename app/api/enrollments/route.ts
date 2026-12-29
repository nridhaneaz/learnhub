import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentDatabaseUser } from '@/lib/auth-guards'
import { createEnrollment } from '@/lib/enrollments'
import { prisma } from '@/lib/prisma'

const enrollmentSchema = z.object({ slug: z.string().min(1).max(160) })

export async function POST(request: Request) {
  const user = await getCurrentDatabaseUser()
  if (!user || !user.active || user.role !== 'student') {
    return NextResponse.json({ error: 'Sign in as a student to enroll.' }, { status: 401 })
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
  const parsed = enrollmentSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Select a valid course.' }, { status: 400 })

  const course = await prisma.course.findUnique({
    where: { slug: parsed.data.slug, published: true },
    select: { id: true, price: true },
  })
  if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
  if (course.price > 0) {
    return NextResponse.json({ error: 'Paid course access is granted only after an admin verifies your payment.' }, { status: 402 })
  }

  try {
    const result = await createEnrollment(user.id, course.id)
    return NextResponse.json({ enrolled: true, enrollmentId: result.enrollment.id })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      console.error('Enrollment failed:', error)
    }
    return NextResponse.json({ error: 'Could not enroll in this course.' }, { status: 500 })
  }
}
