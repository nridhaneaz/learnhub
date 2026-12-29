import { notFound, redirect } from 'next/navigation'
import { getCurrentAdminDatabaseUser, getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'
import { getVideoReadiness } from '@/lib/video-providers'
import { AdminPortal, StudentPortal, type AdminData, type AdminModule } from './managed-portals'
import type { AdminCourseWorkspaceData } from './admin-course-workspace'
import { courses as presentationCourses } from './data'
import { AuthPage } from './public-pages'
import { SiteHeader } from './site-header'
import { adminRoutes } from '@/lib/routes'

function studentCourseSelect(userId: string) {
  return {
    id: true,
    slug: true,
    title: true,
    category: true,
    level: true,
    image: true,
    instructor: true,
    lessons: {
      select: {
        id: true,
        title: true,
        position: true,
        durationMin: true,
        progress: { where: { userId }, select: { completedAt: true } },
      },
      orderBy: { position: 'asc' as const },
    },
  } as const
}

function loginRedirect(path: string): never {
  redirect(`/login?callbackUrl=${encodeURIComponent(path)}`)
}

function adminLoginRedirect(path: string): never {
  redirect(adminRoutes.login(path))
}

export async function StudentDashboardServer({ section }: { section: string }) {
  const path = section === 'overview' ? '/dashboard' : `/dashboard/${encodeURIComponent(section)}`
  const user = await getCurrentDatabaseUser()
  if (!user || !user.active) {
    loginRedirect(path)
  }
  if (user.role !== 'student') redirect(adminRoutes.overview())

  const profile = await prisma.user.findUnique({
    where: { id: user.id },
    select: { id: true, name: true, email: true, bio: true, createdAt: true },
  })
  if (!profile) loginRedirect(path)

  const enrollments = await prisma.enrollment.findMany({
    where: {
      userId: user.id,
      course: {
        OR: [
          { price: 0 },
          { payments: { some: { userId: user.id, status: 'completed' } } },
        ],
      },
    },
    select: { createdAt: true, course: { select: studentCourseSelect(user.id) } },
    orderBy: { createdAt: 'desc' },
  })
  const courses = enrollments.map(({ createdAt, course }) => {
    const completedLessons = course.lessons.filter((lesson) => lesson.progress.length > 0)
    const completionDates = completedLessons.flatMap((lesson) => lesson.progress.map((entry) => entry.completedAt))
    const completionPercent = course.lessons.length
      ? Math.round((completedLessons.length / course.lessons.length) * 100)
      : 0

    return {
      id: course.id,
      slug: course.slug,
      title: course.title,
      category: course.category,
      level: course.level,
      image: course.image,
      instructor: course.instructor,
      enrolledAt: createdAt.toISOString(),
      lessonCount: course.lessons.length,
      completedLessonCount: completedLessons.length,
      completionPercent,
      completedAt: completionDates.length
        ? new Date(Math.max(...completionDates.map((date) => date.getTime()))).toISOString()
        : null,
      durationMin: course.lessons.reduce((total, lesson) => total + (lesson.durationMin ?? 0), 0),
      lessons: course.lessons.map((lesson) => ({
        id: lesson.id,
        title: lesson.title,
        position: lesson.position,
        durationMin: lesson.durationMin,
        completed: lesson.progress.length > 0,
      })),
    }
  })

  return (
    <StudentPortal
      section={section}
      user={{
        id: profile.id,
        name: profile.name,
        email: profile.email,
        bio: profile.bio ?? '',
        createdAt: profile.createdAt.toISOString(),
      }}
      courses={courses}
    />
  )
}

export async function AdminDashboardServer({ section }: { section: string }) {
  const path = section === 'overview' ? adminRoutes.overview() : adminRoutes.section(section)
  const user = await getCurrentAdminDatabaseUser()
  if (!user || !user.active) adminLoginRedirect(path)
  if (user.role !== 'admin') adminLoginRedirect(path)

  const data = await loadAdminPortalData()

  return <AdminPortal section={section} adminName={user.name} data={data} />
}

export async function AdminCourseServer({ id }: { id: string }) {
  const path = adminRoutes.course(id)
  const user = await getCurrentAdminDatabaseUser()
  if (!user || !user.active) adminLoginRedirect(path)
  if (user.role !== 'admin') adminLoginRedirect(path)

  const data = await loadAdminPortalData()
  const course = id === 'new' ? null : data.courses.find((item) => item.id === id) ?? null
  if (id !== 'new' && !course) notFound()

  const courseWorkspace: AdminCourseWorkspaceData = {
    course,
    categories: data.categories,
    modules: data.modules.filter((module) => module.courseId === course?.id),
    existingSlugs: data.courses.map((item) => item.slug),
    lessons: course ? data.lessons.filter((lesson) => lesson.courseId === course.id) : [],
    enrollments: course ? data.enrollments.filter((enrollment) => enrollment.courseId === course.id) : [],
  }

  return <AdminPortal section="course-editor" adminName={user.name} data={data} courseWorkspace={courseWorkspace} />
}

async function loadAdminPortalData(): Promise<AdminData> {
  const [students, courses, categories, modules, enrollments, payments] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'student' },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        bio: true,
        active: true,
        createdAt: true,
        _count: { select: { enrollments: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.course.findMany({
      select: {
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
        published: true,
        _count: { select: { lessons: true, enrollments: true, payments: true } },
      },
      orderBy: { title: 'asc' },
    }),
    prisma.category.findMany({
      select: { id: true, name: true, createdAt: true },
      orderBy: { name: 'asc' },
    }),
    prisma.courseModule.findMany({
      select: {
        id: true,
        courseId: true,
        title: true,
        position: true,
        resourcePdfName: true,
        _count: { select: { lessons: true } },
        exam: {
          select: {
            id: true,
            title: true,
            description: true,
            durationMin: true,
            passPercent: true,
            maxAttempts: true,
            revealAnswers: true,
            shuffleQuestions: true,
            published: true,
            questions: {
              select: {
                id: true,
                type: true,
                text: true,
                marks: true,
                explanation: true,
                options: {
                  select: { id: true, text: true, isCorrect: true },
                  orderBy: { position: 'asc' },
                },
              },
              orderBy: { position: 'asc' },
            },
          },
        },
      },
      orderBy: [{ courseId: 'asc' }, { position: 'asc' }],
    }),
    prisma.enrollment.findMany({
      select: {
        id: true,
        userId: true,
        courseId: true,
        createdAt: true,
        user: { select: { id: true, name: true, email: true } },
        course: { select: { id: true, title: true, slug: true, price: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.payment.findMany({
      select: {
        id: true,
        reference: true,
        senderPhone: true,
        amount: true,
        status: true,
        createdAt: true,
        user: { select: { name: true, email: true, phone: true } },
        course: { select: { title: true, slug: true } },
      },
      orderBy: { createdAt: 'desc' },
    }),
  ])
  const lessons = await prisma.lesson.findMany({
    select: {
      id: true,
      courseId: true,
      course: { select: { title: true, price: true } },
      moduleId: true,
      module: { select: { title: true } },
      title: true,
      position: true,
      durationMin: true,
      summary: true,
      overview: true,
      learningObjectives: true,
      notes: true,
      notesPdfName: true,
      worksheetPdfName: true,
      provider: true,
      isPreview: true,
      youtubeId: true,
      hlsPath: true,
      bunnyVideoId: true,
    },
    orderBy: [{ course: { title: 'asc' } }, { position: 'asc' }],
  })

  return {
    students: students.map((student) => ({
      ...student,
      createdAt: student.createdAt.toISOString(),
    })),
    courses: courses.map((course) => ({
      ...course,
      hours: presentationCourses.find((item) => item.slug === course.slug)?.hours ?? 0,
    })),
    categories: categories.map((category) => ({
      ...category,
      createdAt: category.createdAt.toISOString(),
    })),
    modules: modules.map((module): AdminModule => ({
      id: module.id,
      courseId: module.courseId,
      title: module.title,
      position: module.position,
      lessonCount: module._count.lessons,
      resourcePdfName: module.resourcePdfName,
      exam: module.exam,
    })),
    lessons: lessons.map(({ course, youtubeId, hlsPath, bunnyVideoId, module, ...lesson }) => {
      const videoReadiness = getVideoReadiness({ youtubeId, hlsPath, bunnyVideoId })
      return {
        ...lesson,
        courseTitle: course.title,
        coursePrice: course.price,
        moduleTitle: module.title,
        videoReady: videoReadiness[lesson.provider],
        videoReadiness,
      }
    }),
    enrollments: enrollments.map((enrollment) => ({
      ...enrollment,
      createdAt: enrollment.createdAt.toISOString(),
    })),
    payments: payments.map((payment) => {
      const verificationDueAt = new Date(payment.createdAt.getTime() + 72 * 60 * 60 * 1000)
      return {
        ...payment,
        createdAt: payment.createdAt.toISOString(),
        verificationDueAt: verificationDueAt.toISOString(),
        overdue: payment.status === 'pending' && verificationDueAt.getTime() < Date.now(),
      }
    }),
  }
}

export async function AdminLoginServer({ callbackUrl }: { callbackUrl?: string }) {
  const user = await getCurrentAdminDatabaseUser()
  if (user?.active && user.role === 'admin') {
    let destination: string = adminRoutes.overview()
    if (callbackUrl) {
      try {
        const url = new URL(callbackUrl, 'http://learnhub.local')
        if (url.origin === 'http://learnhub.local' && adminRoutes.isPath(url.pathname) && url.pathname !== adminRoutes.login()) {
          destination = `${url.pathname}${url.search}${url.hash}`
        }
      } catch {
        destination = adminRoutes.overview()
      }
    }
    redirect(destination)
  }

  return (
    <>
      <SiteHeader />
      <AuthPage mode="login" audience="admin" callbackUrl={callbackUrl} />
    </>
  )
}
