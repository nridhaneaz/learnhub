import { PaymentStatus, Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const senderPhoneSchema = z.string()
  .trim()
  .max(32)
  .transform((value) => value.replace(/[\s()-]/g, ''))
  .refine((value) => /^(?:01[3-9]\d{8}|\+?8801[3-9]\d{8})$/.test(value), 'Enter a valid bKash sender number.')
  .transform((value) => value.startsWith('+') ? value : value.startsWith('880') ? `+${value}` : `+88${value}`)

const paymentRequestSchema = z.object({
  slug: z.string().trim().min(1).max(160),
  senderPhone: senderPhoneSchema,
}).strict()

export async function POST(request: Request) {
  const user = await getCurrentDatabaseUser()
  if (!user || !user.active || user.role !== 'student') {
    return NextResponse.json({ error: 'Sign in as a student to submit payment.' }, { status: 401 })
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
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  const parsed = paymentRequestSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid bKash sender number.' }, { status: 400 })

  const course = await prisma.course.findUnique({
    where: { slug: parsed.data.slug, published: true },
    select: { id: true, price: true },
  })
  if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
  if (course.price <= 0) return NextResponse.json({ error: 'This course does not require payment.' }, { status: 400 })

  const [enrollment, verifiedPayment, pendingPayment] = await Promise.all([
    prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: user.id, courseId: course.id } },
      select: { id: true },
    }),
    prisma.payment.findFirst({
      where: { userId: user.id, courseId: course.id, status: PaymentStatus.completed },
      select: { id: true },
    }),
    prisma.payment.findFirst({
      where: { userId: user.id, courseId: course.id, status: PaymentStatus.pending },
      select: { id: true },
    }),
  ])
  if (enrollment && verifiedPayment) return NextResponse.json({ error: 'You already have access to this course.' }, { status: 409 })
  if (pendingPayment) return NextResponse.json({ error: 'Your payment is already waiting for admin verification.' }, { status: 409 })

  try {
    const payment = await prisma.payment.create({
      data: {
        senderPhone: parsed.data.senderPhone,
        userId: user.id,
        courseId: course.id,
        amount: course.price,
        status: PaymentStatus.pending,
      },
      select: { id: true, createdAt: true },
    })
    return NextResponse.json({ submitted: true, paymentId: payment.id, createdAt: payment.createdAt.toISOString() }, { status: 201 })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'This payment request has already been submitted.' }, { status: 409 })
    }
    console.error('Payment request failed:', error)
    return NextResponse.json({ error: 'Could not submit your payment for verification.' }, { status: 500 })
  }
}
