import { PaymentStatus, Prisma, UserRole } from '@prisma/client'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { BUNNY_VIDEO_ID_REGEX } from '@/lib/bunny'
import { createEnrollment } from '@/lib/enrollments'
import { prisma } from '@/lib/prisma'
import { isFreeProvider, isHlsProvider, VIDEO_PROVIDERS } from '@/lib/video-providers'

const idSchema = z.string().min(1).max(64)
const categorySchema = z.object({ name: z.string().trim().min(1).max(80) }).strict()
const uploadedCourseImagePathSchema = z.string().regex(/^\/api\/courses\/[A-Za-z0-9_-]+\/image$/).max(2000)
const optionalCourseItemsSchema = z.string().max(4000)
  .transform((value) => value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean).join('\n'))
  .refine((value) => value.split('\n').filter(Boolean).length <= 12, 'Add no more than 12 items.')
  .refine((value) => value.split('\n').every((item) => item.length <= 180), 'Each item must be 180 characters or fewer.')
const courseSchema = z.object({
  title: z.string().trim().min(1).max(160),
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(160),
  category: z.string().trim().min(1).max(80),
  level: z.string().trim().min(1).max(80),
  description: z.string().trim().min(1).max(10000),
  learningOutcomes: optionalCourseItemsSchema.optional(),
  includedItems: optionalCourseItemsSchema.optional(),
  price: z.number().int().min(0).max(2147483647),
  image: z.union([z.literal(''), z.string().url().max(2000), uploadedCourseImagePathSchema]).optional().transform((image) => image || '/placeholder.jpg'),
  instructor: z.string().trim().min(1).max(120),
  published: z.boolean(),
}).strict()
const courseUpdateSchema = courseSchema.omit({ slug: true }).partial().strict()
const moduleSchema = z.object({
  courseId: idSchema,
  title: z.string().trim().min(1).max(160),
}).strict()
const moduleUpdateSchema = z.object({
  id: idSchema,
  title: z.string().trim().min(1).max(160).optional(),
  position: z.number().int().min(1).max(10000).optional(),
}).strict()
const lessonSchema = z.object({
  courseId: idSchema,
  moduleId: idSchema,
  title: z.string().trim().min(1).max(200),
  position: z.number().int().min(1).max(10000),
  durationMin: z.number().int().min(0).max(10000).nullable().optional(),
  summary: z.string().trim().max(500).nullable().optional(),
  overview: z.string().trim().max(10000).nullable().optional(),
  learningObjectives: optionalCourseItemsSchema.nullable().optional(),
  notes: z.string().trim().max(10000).nullable().optional(),
  provider: z.enum(VIDEO_PROVIDERS),
  youtubeId: z.string().trim().min(1).max(200).nullable().optional(),
  bunnyVideoId: z.string().trim().regex(BUNNY_VIDEO_ID_REGEX, 'Enter a valid Bunny Stream video ID.').nullable().optional(),
  isPreview: z.boolean(),
}).strict()
const editableLessonSchema = lessonSchema.omit({ courseId: true }).partial().strict()
const paidLessonSchema = (isPaidCourse: boolean) => z.object({
  provider: z.enum(VIDEO_PROVIDERS),
  isPreview: z.boolean(),
}).superRefine(({ provider, isPreview }, context) => {
  if (isPaidCourse && isFreeProvider(provider) && !isPreview) {
    context.addIssue({
      code: 'custom',
      message: 'YouTube lessons in paid courses must be marked as a free preview.',
    })
  }
})
const enrollmentSchema = z.object({
  email: z.string().trim().email().max(254).transform((email) => email.toLowerCase()),
  courseId: idSchema,
}).strict()
const idOnlySchema = z.object({ id: idSchema }).strict()

async function adminDeniedResponse(request: Request) {
  const user = await getCurrentAdminDatabaseUser()
  if (!user) return NextResponse.json({ error: 'Admin sign-in required.' }, { status: 401 })
  if (!user.active || user.role !== 'admin') {
    return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })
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

  return null
}

async function requestBody(request: Request): Promise<unknown> {
  return request.json()
}

export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { resource } = await context.params
  let body: unknown
  try {
    body = await requestBody(request)
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  try {
    if (resource === 'categories') {
      const parsed = categorySchema.safeParse(body)
      if (!parsed.success) return invalidInput()
      const category = await prisma.category.create({ data: parsed.data, select: { id: true, name: true } })
      return NextResponse.json(category, { status: 201 })
    }

    if (resource === 'courses') {
      const parsed = courseSchema.safeParse(body)
      if (!parsed.success) return invalidInput()
      const category = await prisma.category.findUnique({ where: { name: parsed.data.category }, select: { id: true } })
      if (!category) return NextResponse.json({ error: 'Create the category before assigning it to a course.' }, { status: 400 })
      const course = await prisma.course.create({ data: parsed.data, select: { id: true, slug: true, title: true } })
      return NextResponse.json(course, { status: 201 })
    }

    if (resource === 'modules') {
      const parsed = moduleSchema.safeParse(body)
      if (!parsed.success) return invalidInput()
      const course = await prisma.course.findUnique({ where: { id: parsed.data.courseId }, select: { id: true, price: true } })
      if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      const module = await prisma.$transaction(async (transaction) => {
        const existing = await transaction.courseModule.findMany({
          where: { courseId: course.id },
          select: { id: true },
          orderBy: { position: 'asc' },
        })
        return transaction.courseModule.create({
          data: { ...parsed.data, position: existing.length + 1 },
          select: { id: true, courseId: true, title: true, position: true },
        })
      })
      return NextResponse.json(module, { status: 201 })
    }

    if (resource === 'lessons') {
      const parsed = lessonSchema.safeParse(body)
      if (!parsed.success) return invalidInput()
      const { courseId, moduleId, position, ...lessonData } = parsed.data
      const course = await prisma.course.findUnique({ where: { id: courseId }, select: { price: true } })
      if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      const accessParsed = paidLessonSchema(course.price > 0).safeParse(lessonData)
      if (!accessParsed.success) return invalidInput(accessParsed.error.issues[0]?.message)
      const lesson = await prisma.$transaction(async (transaction) => {
        const courseModule = await transaction.courseModule.findFirst({
          where: { id: moduleId, courseId },
          select: { id: true },
        })
        if (!courseModule) throw new InvalidCourseModuleError()
        const existingLessons = await transaction.lesson.findMany({
          where: { courseId },
          select: { id: true },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        })
        if (position > existingLessons.length + 1) throw new InvalidLessonPositionError()

        const created = await transaction.lesson.create({
          data: {
            ...lessonData,
            courseId,
            moduleId,
            position: existingLessons.length + 1,
            youtubeId: isFreeProvider(lessonData.provider) ? lessonData.youtubeId ?? null : null,
            bunnyVideoId: !isFreeProvider(lessonData.provider) && !isHlsProvider(lessonData.provider) ? lessonData.bunnyVideoId ?? null : null,
          },
          select: { id: true },
        })
        const orderedIds = existingLessons.map((item) => item.id)
        orderedIds.splice(position - 1, 0, created.id)
        await setLessonPositions(transaction, orderedIds)
        return transaction.lesson.findUnique({
          where: { id: created.id },
          select: { id: true, title: true, position: true },
        })
      })
      return NextResponse.json(lesson, { status: 201 })
    }

    if (resource === 'enrollments') {
      const parsed = enrollmentSchema.safeParse(body)
      if (!parsed.success) return invalidInput()
      const student = await prisma.user.findUnique({
        where: { email: parsed.data.email },
        select: { id: true, role: true },
      })
      if (!student || student.role !== UserRole.student) {
        return NextResponse.json({ error: 'No student account exists for that email.' }, { status: 404 })
      }
      const course = await prisma.course.findUnique({ where: { id: parsed.data.courseId }, select: { id: true, price: true } })
      if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      if (course.price > 0) {
        return NextResponse.json({ error: 'Paid course access is granted only after an admin verifies a student payment.' }, { status: 409 })
      }

      const result = await createEnrollment(student.id, course.id)
      return NextResponse.json(result.enrollment, { status: result.created ? 201 : 200 })
    }

    if (resource === 'payments') {
      return NextResponse.json({ error: 'Students must submit payment requests from the course page.' }, { status: 400 })
    }

    return NextResponse.json({ error: 'Unknown admin resource.' }, { status: 404 })
  } catch (error) {
    if (error instanceof InvalidLessonPositionError) {
      return NextResponse.json({ error: 'Choose a position within the lesson list.' }, { status: 400 })
    }
    if (error instanceof InvalidCourseModuleError) {
      return NextResponse.json({ error: 'Choose a module in this course.' }, { status: 400 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'A record with the same unique value already exists.' }, { status: 409 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2003') {
      return NextResponse.json({ error: 'The selected related record does not exist.' }, { status: 400 })
    }
    console.error(`Admin create failed for ${resource}:`, error)
    return NextResponse.json({ error: 'Could not create the requested record.' }, { status: 500 })
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ resource: string }> }) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { resource } = await context.params
  let body: unknown
  try {
    body = await requestBody(request)
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) return invalidInput()
  const value = body as Record<string, unknown>
  const id = idSchema.safeParse(value.id)
  if (!id.success) return invalidInput()

  try {
    if (resource === 'categories') {
      const parsed = z.object({ id: idSchema, ...categorySchema.shape }).strict().safeParse(value)
      if (!parsed.success) return invalidInput()
      const existing = await prisma.category.findUnique({ where: { id: parsed.data.id }, select: { name: true } })
      if (!existing) return NextResponse.json({ error: 'Category not found.' }, { status: 404 })
      const category = await prisma.$transaction(async (transaction) => {
        await transaction.course.updateMany({
          where: { category: existing.name },
          data: { category: parsed.data.name },
        })
        return transaction.category.update({
          where: { id: parsed.data.id },
          data: { name: parsed.data.name },
          select: { id: true, name: true },
        })
      })
      return NextResponse.json(category)
    }

    if (resource === 'students') {
      const parsed = z.object({ id: idSchema, name: z.string().trim().min(1).max(100).optional(), active: z.boolean().optional() }).strict().safeParse(value)
      if (!parsed.success || (parsed.data.name === undefined && parsed.data.active === undefined)) return invalidInput()
      const student = await prisma.user.update({
        where: { id: parsed.data.id, role: UserRole.student },
        data: { name: parsed.data.name, active: parsed.data.active },
        select: { id: true, name: true, active: true },
      })
      return NextResponse.json(student)
    }

    if (resource === 'courses') {
      const parsed = z.object({ id: idSchema, ...courseUpdateSchema.shape }).strict().safeParse(value)
      if (!parsed.success || Object.keys(parsed.data).length < 2) return invalidInput()
      const { id: courseId, ...data } = parsed.data
      if (data.category && !(await prisma.category.findUnique({ where: { name: data.category }, select: { id: true } }))) {
        return NextResponse.json({ error: 'The selected category does not exist.' }, { status: 400 })
      }
      const course = await prisma.course.update({ where: { id: courseId }, data, select: { id: true, title: true, published: true } })
      return NextResponse.json(course)
    }

    if (resource === 'modules') {
      const parsed = moduleUpdateSchema.safeParse(value)
      if (!parsed.success || (parsed.data.title === undefined && parsed.data.position === undefined)) return invalidInput()
      const { id: moduleId, title, position } = parsed.data
      const module = await prisma.$transaction(async (transaction) => {
        const existing = await transaction.courseModule.findUnique({
          where: { id: moduleId },
          select: { id: true, courseId: true, position: true },
        })
        if (!existing) return null
        if (position === undefined || position === existing.position) {
          return transaction.courseModule.update({
            where: { id: moduleId },
            data: { title },
            select: { id: true, courseId: true, title: true, position: true },
          })
        }

        const orderedModules = await transaction.courseModule.findMany({
          where: { courseId: existing.courseId },
          select: { id: true },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        })
        if (position > orderedModules.length) throw new InvalidModulePositionError()

        const reorderedIds = orderedModules.map((item) => item.id)
        const currentIndex = reorderedIds.indexOf(moduleId)
        reorderedIds.splice(currentIndex, 1)
        reorderedIds.splice(position - 1, 0, moduleId)
        await setModulePositions(transaction, reorderedIds)

        return transaction.courseModule.update({
          where: { id: moduleId },
          data: { title },
          select: { id: true, courseId: true, title: true, position: true },
        })
      })
      if (!module) return NextResponse.json({ error: 'Module not found.' }, { status: 404 })
      return NextResponse.json(module)
    }

    if (resource === 'lessons') {
      const parsed = z.object({ id: idSchema, ...editableLessonSchema.shape }).strict().safeParse(value)
      if (!parsed.success || Object.keys(parsed.data).length < 2) return invalidInput()
      const { id: lessonId, ...data } = parsed.data
      const { position, ...lessonData } = data
      const lesson = await prisma.$transaction(async (transaction) => {
        const existing = await transaction.lesson.findUnique({
          where: { id: lessonId },
          select: {
            id: true,
            courseId: true,
            position: true,
            provider: true,
            isPreview: true,
            course: { select: { price: true } },
          },
        })
        if (!existing) return null
        const accessParsed = paidLessonSchema(existing.course.price > 0).safeParse({
          provider: lessonData.provider ?? existing.provider,
          isPreview: lessonData.isPreview ?? existing.isPreview,
        })
        if (!accessParsed.success) throw new InvalidPaidYoutubeLessonError()
        if (data.moduleId) {
          const courseModule = await transaction.courseModule.findFirst({
            where: { id: data.moduleId, courseId: existing.courseId },
            select: { id: true },
          })
          if (!courseModule) throw new InvalidCourseModuleError()
        }

        const updatedData = lessonData

        if (position === undefined || position === existing.position) {
          return transaction.lesson.update({
            where: { id: lessonId },
            data: updatedData,
            select: { id: true, title: true, position: true },
          })
        }

        const orderedLessons = await transaction.lesson.findMany({
          where: { courseId: existing.courseId },
          select: { id: true },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        })
        if (position > orderedLessons.length) throw new InvalidLessonPositionError()

        const reorderedIds = orderedLessons.map((lesson) => lesson.id)
        const currentIndex = reorderedIds.indexOf(lessonId)
        reorderedIds.splice(currentIndex, 1)
        reorderedIds.splice(position - 1, 0, lessonId)

        await setLessonPositions(transaction, reorderedIds)

        return transaction.lesson.update({
          where: { id: lessonId },
          data: updatedData,
          select: { id: true, title: true, position: true },
        })
      })
      if (!lesson) return NextResponse.json({ error: 'Lesson not found.' }, { status: 404 })
      return NextResponse.json(lesson)
    }

    if (resource === 'payments') {
      const parsed = z.object({ id: idSchema, status: z.nativeEnum(PaymentStatus) }).strict().safeParse(value)
      if (!parsed.success) return invalidInput()
      const result = await prisma.$transaction(async (transaction) => {
        const payment = await transaction.payment.findUnique({
          where: { id: parsed.data.id },
          select: {
            id: true,
            userId: true,
            courseId: true,
            amount: true,
            status: true,
            user: { select: { role: true, active: true } },
            course: { select: { price: true } },
          },
        })
        if (!payment) return { error: 'Payment not found.', status: 404 as const }

        if (payment.status === PaymentStatus.pending && parsed.data.status === PaymentStatus.completed) {
          if (payment.amount <= 0 || payment.course.price <= 0 || payment.user.role !== UserRole.student || !payment.user.active) {
            return { error: 'This payment cannot be approved for course access.', status: 409 as const }
          }
          await transaction.payment.update({
            where: { id: payment.id, status: PaymentStatus.pending },
            data: { status: PaymentStatus.completed },
          })
          await transaction.enrollment.upsert({
            where: { userId_courseId: { userId: payment.userId, courseId: payment.courseId } },
            update: {},
            create: { userId: payment.userId, courseId: payment.courseId },
          })
          return { payment: { id: payment.id, status: PaymentStatus.completed } }
        }

        if (payment.status === PaymentStatus.pending && parsed.data.status === PaymentStatus.failed) {
          await transaction.payment.update({
            where: { id: payment.id, status: PaymentStatus.pending },
            data: { status: PaymentStatus.failed },
          })
          return { payment: { id: payment.id, status: PaymentStatus.failed } }
        }

        if (payment.status === PaymentStatus.completed && parsed.data.status === PaymentStatus.refunded) {
          await transaction.payment.update({
            where: { id: payment.id, status: PaymentStatus.completed },
            data: { status: PaymentStatus.refunded },
          })
          await transaction.lessonProgress.deleteMany({
            where: { userId: payment.userId, lesson: { courseId: payment.courseId } },
          })
          await transaction.enrollment.deleteMany({
            where: { userId: payment.userId, courseId: payment.courseId },
          })
          return { payment: { id: payment.id, status: PaymentStatus.refunded } }
        }

        if (payment.status === PaymentStatus.refunded && parsed.data.status === PaymentStatus.completed) {
          if (payment.amount <= 0 || payment.course.price <= 0 || payment.user.role !== UserRole.student || !payment.user.active) {
            return { error: 'This refunded payment cannot be restored for course access.', status: 409 as const }
          }
          const restored = await transaction.payment.updateMany({
            where: { id: payment.id, status: PaymentStatus.refunded },
            data: { status: PaymentStatus.completed },
          })
          if (!restored.count) {
            return { error: 'This payment is no longer refunded.', status: 409 as const }
          }
          await transaction.enrollment.upsert({
            where: { userId_courseId: { userId: payment.userId, courseId: payment.courseId } },
            update: {},
            create: { userId: payment.userId, courseId: payment.courseId },
          })
          return { payment: { id: payment.id, status: PaymentStatus.completed } }
        }

        return { error: 'This payment status transition is not allowed.', status: 409 as const }
      })
      if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
      return NextResponse.json(result.payment)
    }

    return NextResponse.json({ error: 'This resource cannot be updated.' }, { status: 400 })
  } catch (error) {
    if (error instanceof InvalidPaidYoutubeLessonError) {
      return invalidInput('YouTube lessons in paid courses must be marked as a free preview.')
    }
    if (error instanceof InvalidLessonPositionError) {
      return NextResponse.json({ error: 'Choose a position within the lesson list.' }, { status: 400 })
    }
    if (error instanceof InvalidModulePositionError) {
      return NextResponse.json({ error: 'Choose a position within the module list.' }, { status: 400 })
    }
    if (error instanceof InvalidCourseModuleError) {
      return NextResponse.json({ error: 'Choose a module in this course.' }, { status: 400 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return NextResponse.json({ error: 'A record with the same unique value already exists.' }, { status: 409 })
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Record not found.' }, { status: 404 })
    }
    console.error(`Admin update failed for ${resource}:`, error)
    return NextResponse.json({ error: 'Could not update the requested record.' }, { status: 500 })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ resource: string }> }) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { resource } = await context.params
  let body: unknown
  try {
    body = await requestBody(request)
  } catch {
    return NextResponse.json({ error: 'Invalid request body.' }, { status: 400 })
  }
  const parsed = idOnlySchema.safeParse(body)
  if (!parsed.success) return invalidInput()

  try {
    if (resource === 'categories') {
      const category = await prisma.category.findUnique({ where: { id: parsed.data.id }, select: { name: true } })
      if (!category) return NextResponse.json({ error: 'Category not found.' }, { status: 404 })
      const courseCount = await prisma.course.count({ where: { category: category.name } })
      if (courseCount) return NextResponse.json({ error: 'Reassign or remove this category’s courses first.' }, { status: 409 })
      await prisma.category.delete({ where: { id: parsed.data.id } })
    } else if (resource === 'modules') {
      const deleted = await prisma.$transaction(async (transaction) => {
        const module = await transaction.courseModule.findUnique({
          where: { id: parsed.data.id },
          select: { id: true, courseId: true, _count: { select: { lessons: true } } },
        })
        if (!module) return { found: false, removed: false }
        if (module._count.lessons) return { found: true, removed: false }

        await transaction.courseModule.delete({ where: { id: module.id } })
        const remaining = await transaction.courseModule.findMany({
          where: { courseId: module.courseId },
          select: { id: true },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        })
        await setModulePositions(transaction, remaining.map((item) => item.id))
        return { found: true, removed: true }
      })
      if (!deleted.found) return NextResponse.json({ error: 'Module not found.' }, { status: 404 })
      if (!deleted.removed) return NextResponse.json({ error: 'Move or delete this module’s lessons first.' }, { status: 409 })
    } else if (resource === 'courses') {
      const relatedCount = await prisma.course.findUnique({
        where: { id: parsed.data.id },
        select: { _count: { select: { enrollments: true, payments: true } } },
      })
      if (!relatedCount) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      if (relatedCount._count.enrollments || relatedCount._count.payments) {
        return NextResponse.json({ error: 'Courses with enrollments or payments cannot be deleted.' }, { status: 409 })
      }
      await prisma.course.delete({ where: { id: parsed.data.id } })
    } else if (resource === 'lessons') {
      const deleted = await prisma.$transaction(async (transaction) => {
        const lesson = await transaction.lesson.findUnique({
          where: { id: parsed.data.id },
          select: { id: true, courseId: true },
        })
        if (!lesson) return false
        await transaction.lesson.delete({ where: { id: lesson.id } })
        const remaining = await transaction.lesson.findMany({
          where: { courseId: lesson.courseId },
          select: { id: true },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
        })
        await setLessonPositions(transaction, remaining.map((item) => item.id))
        return true
      })
      if (!deleted) return NextResponse.json({ error: 'Lesson not found.' }, { status: 404 })
    } else if (resource === 'enrollments') {
      const enrollment = await prisma.enrollment.findUnique({
        where: { id: parsed.data.id },
        select: { userId: true, courseId: true },
      })
      if (!enrollment) return NextResponse.json({ error: 'Enrollment not found.' }, { status: 404 })
      await prisma.$transaction([
        prisma.lessonProgress.deleteMany({
          where: { userId: enrollment.userId, lesson: { courseId: enrollment.courseId } },
        }),
        prisma.enrollment.delete({ where: { id: parsed.data.id } }),
      ])
    } else if (resource === 'payments') {
      await prisma.payment.delete({ where: { id: parsed.data.id } })
    } else {
      return NextResponse.json({ error: 'This resource cannot be deleted.' }, { status: 400 })
    }

    return NextResponse.json({ deleted: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return NextResponse.json({ error: 'Record not found.' }, { status: 404 })
    }
    console.error(`Admin delete failed for ${resource}:`, error)
    return NextResponse.json({ error: 'Could not delete the requested record.' }, { status: 500 })
  }
}

function invalidInput(message = 'The submitted data is invalid.') {
  return NextResponse.json({ error: message }, { status: 400 })
}

class InvalidPaidYoutubeLessonError extends Error {}
class InvalidLessonPositionError extends Error {}
class InvalidModulePositionError extends Error {}
class InvalidCourseModuleError extends Error {}

async function setLessonPositions(transaction: Prisma.TransactionClient, lessonIds: string[]) {
  for (let index = 0; index < lessonIds.length; index += 1) {
    await transaction.lesson.update({
      where: { id: lessonIds[index] },
      data: { position: -(index + 1) },
    })
  }
  for (let index = 0; index < lessonIds.length; index += 1) {
    await transaction.lesson.update({
      where: { id: lessonIds[index] },
      data: { position: index + 1 },
    })
  }
}

async function setModulePositions(transaction: Prisma.TransactionClient, moduleIds: string[]) {
  for (let index = 0; index < moduleIds.length; index += 1) {
    await transaction.courseModule.update({
      where: { id: moduleIds[index] },
      data: { position: -(index + 1) },
    })
  }
  for (let index = 0; index < moduleIds.length; index += 1) {
    await transaction.courseModule.update({
      where: { id: moduleIds[index] },
      data: { position: index + 1 },
    })
  }
}
