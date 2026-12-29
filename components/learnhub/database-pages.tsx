import { notFound, redirect } from 'next/navigation'
import type { Prisma } from '@prisma/client'
import { ClassroomPage } from './classroom'
import {
  courses as presentationCourses,
  DEFAULT_COURSE_INCLUDED_ITEMS,
  type Course,
  type PublicLesson,
  type PublicModule,
} from './data'
import { CourseDetailPage, CoursesPage } from './public-pages'
import { SiteHeader } from './site-header'
import { prisma } from '@/lib/prisma'
import { getCurrentAdminDatabaseUser, getCurrentDatabaseUser } from '@/lib/auth-guards'
import { publicRoutes } from '@/lib/routes'
import { isFreeProvider } from '@/lib/video-providers'

const publicCourseSelect = {
  id: true,
  slug: true,
  title: true,
  category: true,
  level: true,
  description: true,
  learningOutcomes: true,
  includedItems: true,
  price: true,
  image: true,
  instructor: true,
  _count: { select: { lessons: true, enrollments: true } },
} satisfies Prisma.CourseSelect

const publicLessonSelect = {
  id: true,
  position: true,
  title: true,
  durationMin: true,
  summary: true,
  overview: true,
  learningObjectives: true,
  notes: true,
  notesPdfName: true,
  worksheetPdfName: true,
  provider: true,
  isPreview: true,
} satisfies Prisma.LessonSelect

const publicModuleSelect = {
  id: true,
  title: true,
  position: true,
  resourcePdfName: true,
  lessons: {
    select: publicLessonSelect,
    orderBy: { position: 'asc' },
  },
} satisfies Prisma.CourseModuleSelect

const classroomModuleSelect = {
  ...publicModuleSelect,
  exam: {
    select: {
      id: true,
      title: true,
      description: true,
      durationMin: true,
      maxAttempts: true,
      published: true,
      _count: { select: { questions: true } },
    },
  },
} satisfies Prisma.CourseModuleSelect

type SelectedCourse = Prisma.CourseGetPayload<{ select: typeof publicCourseSelect }>

function parseCourseItems(value: string | null): string[] | undefined {
  if (value === null || value === DEFAULT_COURSE_INCLUDED_ITEMS.join('\n')) return undefined
  return value.split(/\r?\n/).map((item) => item.trim()).filter(Boolean)
}

function toCourse(course: SelectedCourse): Course {
  const presentation = presentationCourses.find((item) => item.slug === course.slug)
  const enrollmentCount = course._count.enrollments
  const students = enrollmentCount === 0
    ? '0'
    : new Intl.NumberFormat('en', {
        notation: enrollmentCount >= 1000 ? 'compact' : 'standard',
        maximumFractionDigits: 1,
      }).format(enrollmentCount)

  return {
    slug: course.slug,
    title: course.title,
    category: course.category,
    level: course.level,
    rating: presentation?.rating ?? 0,
    students,
    lessons: course._count.lessons,
    hours: presentation?.hours ?? 0,
    price: course.price,
    originalPrice: presentation?.originalPrice ?? course.price,
    image: course.image,
    instructor: course.instructor,
    initials: presentation?.initials ?? course.instructor.slice(0, 2).toUpperCase(),
    color: presentation?.color ?? 'blue',
    description: course.description,
    learningOutcomes: parseCourseItems(course.learningOutcomes),
    includedItems: parseCourseItems(course.includedItems),
  }
}

function orderCourseRows(rows: SelectedCourse[]) {
  return rows.sort((a, b) => {
    const aIndex = presentationCourses.findIndex((course) => course.slug === a.slug)
    const bIndex = presentationCourses.findIndex((course) => course.slug === b.slug)
    return (aIndex < 0 ? Number.MAX_SAFE_INTEGER : aIndex) - (bIndex < 0 ? Number.MAX_SAFE_INTEGER : bIndex)
  })
}

function toPublicLessons(lessons: {
  id: string
  position: number
  title: string
  durationMin: number | null
  summary: string | null
  overview: string | null
  learningObjectives: string | null
  notes: string | null
  notesPdfName: string | null
  worksheetPdfName: string | null
  provider: PublicLesson['provider']
  isPreview: boolean
  completed?: boolean
}[], includeLessonContent = false): PublicLesson[] {
  return lessons.map((lesson) => ({
    id: lesson.id,
    position: lesson.position,
    title: lesson.title,
    durationMin: lesson.durationMin,
    summary: includeLessonContent ? lesson.summary : null,
    overview: includeLessonContent ? lesson.overview : null,
    learningObjectives: includeLessonContent ? lesson.learningObjectives : null,
    notes: includeLessonContent ? lesson.notes : null,
    notesPdfName: includeLessonContent ? lesson.notesPdfName : null,
    worksheetPdfName: includeLessonContent ? lesson.worksheetPdfName : null,
    provider: lesson.provider,
    isPreview: lesson.isPreview,
    ...(lesson.completed === undefined ? {} : { completed: lesson.completed }),
  }))
}

function toPublicModules(modules: {
  id: string
  title: string
  position: number
  resourcePdfName: string | null
  exam?: PublicModule['exam']
  lessons: Parameters<typeof toPublicLessons>[0]
}[], includeLessonContent = false): PublicModule[] {
  return modules.map((module) => ({
    id: module.id,
    title: module.title,
    position: module.position,
    resourcePdfName: module.resourcePdfName,
    ...(module.exam === undefined ? {} : { exam: module.exam }),
    lessons: toPublicLessons(module.lessons, includeLessonContent),
  }))
}

export async function CourseListServer({ category }: { category?: string }) {
  const [rows, categoryRows] = await Promise.all([
    prisma.course.findMany({ where: { published: true }, select: publicCourseSelect }),
    prisma.category.findMany({ select: { name: true }, orderBy: { name: 'asc' } }),
  ])
  return (
    <>
      <SiteHeader />
      <CoursesPage
        courses={orderCourseRows(rows).map(toCourse)}
        categories={categoryRows.map((item) => item.name)}
        initialCategory={category}
      />
    </>
  )
}

export async function CourseDetailServer({ slug }: { slug: string }) {
  const [row, courseRows, user] = await Promise.all([
    prisma.course.findUnique({
      where: { slug, published: true },
      select: { ...publicCourseSelect, modules: { select: publicModuleSelect, orderBy: { position: 'asc' } } },
    }),
    prisma.course.findMany({ where: { published: true }, select: publicCourseSelect }),
    getCurrentDatabaseUser(),
  ])
  if (!row) notFound()

  const isStudent = user?.active && user.role === 'student'
  const [reviewRows, reviewStats, existingReview] = await Promise.all([
    prisma.courseReview.findMany({
      where: { courseId: row.id },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        user: { select: { name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 100,
    }),
    prisma.courseReview.aggregate({
      where: { courseId: row.id },
      _avg: { rating: true },
      _count: { _all: true },
    }),
    isStudent
      ? prisma.courseReview.findUnique({
          where: { userId_courseId: { userId: user.id, courseId: row.id } },
          select: { rating: true, comment: true },
        })
      : Promise.resolve(null),
  ])
  const course = { ...toCourse(row), rating: reviewStats._avg.rating ?? 0 }
  const modules = toPublicModules(row.modules)
  const relatedCourses = courseRows
    .filter((item) => item.slug !== course.slug)
    .map(toCourse)
    .slice(0, 2)
  const [enrollment, verifiedPayment] = isStudent
    ? await Promise.all([
        prisma.enrollment.findUnique({
          where: { userId_courseId: { userId: user.id, courseId: row.id } },
          select: { id: true },
        }),
        row.price > 0
          ? prisma.payment.findFirst({
              where: { userId: user.id, courseId: row.id, status: 'completed' },
              select: { id: true },
            })
          : Promise.resolve(null),
      ])
    : [null, null]
  const hasCourseAccess = Boolean(enrollment && (row.price === 0 || verifiedPayment))
  const paymentRequest = isStudent && !hasCourseAccess && row.price > 0
    ? await prisma.payment.findFirst({
        where: { userId: user.id, courseId: row.id, status: { in: ['pending', 'failed'] } },
        select: { status: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      })
    : null
  const verificationDueAt = paymentRequest
    ? new Date(paymentRequest.createdAt.getTime() + 72 * 60 * 60 * 1000)
    : null

  return (
    <>
      <SiteHeader />
      <CourseDetailPage
        course={course}
        relatedCourses={relatedCourses}
        modules={modules}
        reviews={reviewRows.map((review) => ({
          id: review.id,
          rating: review.rating,
          comment: review.comment,
          createdAt: review.createdAt.toISOString(),
          name: review.user.name,
        }))}
        reviewCount={reviewStats._count._all}
        reviewAverage={reviewStats._avg.rating ?? 0}
        existingReview={existingReview}
        canReview={hasCourseAccess}
        enrollmentState={!isStudent ? 'logged-out' : hasCourseAccess ? 'enrolled' : 'not-enrolled'}
        paymentRequestState={paymentRequest ? {
          status: paymentRequest.status === 'pending' ? 'pending' : 'failed',
          verificationDueAt: verificationDueAt!.toISOString(),
          overdue: paymentRequest.status === 'pending' && verificationDueAt!.getTime() < Date.now(),
        } : null}
      />
    </>
  )
}

export async function ClassroomServer({ slug }: { slug: string }) {
  const signedInUser = await getCurrentDatabaseUser()
  const user = signedInUser?.active && signedInUser.role === 'student' ? signedInUser : null
  const signedInAdmin = await getCurrentAdminDatabaseUser()
  const admin = signedInAdmin?.active && signedInAdmin.role === 'admin' ? signedInAdmin : null

  const row = await prisma.course.findUnique({
    where: { slug, published: true },
    select: {
      ...publicCourseSelect,
      modules: {
        select: classroomModuleSelect,
        orderBy: { position: 'asc' },
      },
    },
  })
  if (!row) notFound()

  const enrollment = user
    ? await prisma.enrollment.findUnique({
        where: { userId_courseId: { userId: user.id, courseId: row.id } },
        select: { id: true },
      })
    : null
  const verifiedPayment = user && row.price > 0
    ? await prisma.payment.findFirst({
        where: { userId: user.id, courseId: row.id, status: 'completed' },
        select: { id: true },
      })
    : null
  const hasCourseAccess = Boolean(enrollment && (row.price === 0 || verifiedPayment))
  if (row.price > 0 && !hasCourseAccess && !admin) redirect(publicRoutes.course(row.slug))
  const progress = user && hasCourseAccess
    ? await prisma.lessonProgress.findMany({
        where: { userId: user.id, lesson: { courseId: row.id } },
        select: { lessonId: true },
      })
    : []
  const completedLessonIds = new Set(progress.map((entry) => entry.lessonId))
  const visibleExamIds = row.modules.flatMap((module) => (
    module.exam && (admin || (hasCourseAccess && module.exam.published)) ? [module.exam.id] : []
  ))
  const examAttempts = (user || admin) && visibleExamIds.length
    ? await prisma.examAttempt.findMany({
        where: {
          userId: (user ?? admin)!.id,
          examId: { in: visibleExamIds },
        },
        select: { id: true, examId: true, status: true, startedAt: true },
        orderBy: { startedAt: 'desc' },
      })
    : []
  const attemptsByExam = new Map<string, typeof examAttempts>()
  for (const attempt of examAttempts) {
    const existing = attemptsByExam.get(attempt.examId) ?? []
    existing.push(attempt)
    attemptsByExam.set(attempt.examId, existing)
  }

  return (
    <>
      <SiteHeader />
      <ClassroomPage
        course={toCourse(row)}
        modules={toPublicModules(row.modules.map((module) => ({
          ...module,
          exam: module.exam && (admin || (hasCourseAccess && module.exam.published))
            ? {
                id: module.exam.id,
                title: module.exam.title,
                description: module.exam.description,
                durationMin: module.exam.durationMin,
                maxAttempts: module.exam.maxAttempts,
                questionCount: module.exam._count.questions,
                attemptsUsed: attemptsByExam.get(module.exam.id)?.length ?? 0,
                activeAttemptId: attemptsByExam.get(module.exam.id)?.find((attempt) => attempt.status === 'in_progress')?.id ?? null,
                latestAttemptId: attemptsByExam.get(module.exam.id)?.[0]?.id ?? null,
                latestAttemptStatus: attemptsByExam.get(module.exam.id)?.[0]?.status ?? null,
              }
            : null,
          lessons: module.lessons.map((lesson) => {
            const canViewLessonContent = (hasCourseAccess && Boolean(user))
              || isFreeProvider(lesson.provider)
              || lesson.isPreview
            return {
              ...lesson,
              ...(!canViewLessonContent ? {
                summary: null,
                overview: null,
                learningObjectives: null,
                notes: null,
                notesPdfName: null,
                worksheetPdfName: null,
              } : {}),
              completed: completedLessonIds.has(lesson.id),
            }
          }),
        })), true)}
        studentName={user?.name ?? ''}
        isLoggedIn={Boolean(user || admin)}
        isAdmin={Boolean(admin)}
        canTrackProgress={Boolean(user && hasCourseAccess)}
      />
    </>
  )
}
