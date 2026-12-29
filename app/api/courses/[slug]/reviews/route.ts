import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const reviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5).max(1000),
}).strict()

export async function POST(request: Request, context: { params: Promise<{ slug: string }> }) {
  const user = await getCurrentDatabaseUser()
  if (!user?.active || user.role !== 'student') {
    return NextResponse.json({ error: 'Sign in as an active student to review a course.' }, { status: 401 })
  }

  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
      }
    } catch {
      return NextResponse.json({ error: 'Invalid request origin.' }, { status: 403 })
    }
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid review data.' }, { status: 400 })
  }
  const parsed = reviewSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Give a rating from 1 to 5 and a comment of 5 to 1000 characters.' }, { status: 400 })
  }

  const { slug } = await context.params
  const course = await prisma.course.findUnique({
    where: { slug, published: true },
    select: { id: true, price: true },
  })
  if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })

  const [enrollment, verifiedPayment] = await Promise.all([
    prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      select: { id: true },
    }),
    course.price > 0
      ? prisma.payment.findFirst({
          where: { userId: user.id, courseId: course.id, status: 'completed' },
          select: { id: true },
        })
      : Promise.resolve(null),
  ])
  if (!enrollment || (course.price > 0 && !verifiedPayment)) {
    return NextResponse.json({ error: 'Enroll in this course and complete payment before leaving a review.' }, { status: 403 })
  }

  try {
    const review = await prisma.courseReview.upsert({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      create: {
        userId: user.id,
        courseId: course.id,
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      },
      update: {
        rating: parsed.data.rating,
        comment: parsed.data.comment,
      },
      select: { id: true },
    })
    return NextResponse.json({ saved: true, reviewId: review.id })
  } catch (error) {
    console.error('Could not save course review.', error)
    return NextResponse.json({ error: 'Could not save your review.' }, { status: 500 })
  }
}
