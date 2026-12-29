import { auth } from '@/auth'
import { prisma } from '@/lib/prisma'
import { isFreeProvider, isHlsProvider } from '@/lib/video-providers'

export async function checkLessonAccess(lessonId: string, options: { hlsOnly?: boolean } = {}) {
  const lesson = await prisma.lesson.findUnique({
    where: { id: lessonId },
    select: {
      id: true,
      courseId: true,
      provider: true,
      isPreview: true,
      youtubeId: true,
      hlsPath: true,
      hlsKey: true,
      bunnyVideoId: true,
      course: { select: { price: true, published: true } },
    },
  })
  if (!lesson) {
    return { ok: false as const, status: 404, error: 'Not found', reason: 'lesson-missing' as const }
  }
  if (!lesson.course.published) {
    return { ok: false as const, status: 404, error: 'Not found', reason: 'course-unpublished' as const }
  }
  if (options.hlsOnly && !isHlsProvider(lesson.provider)) {
    return { ok: false as const, status: 404, error: 'Video not ready', reason: 'provider-not-hls' as const }
  }

  if (isFreeProvider(lesson.provider) || lesson.isPreview) return { ok: true as const, lesson }

  const studentSession = await auth()
  const sessionUserId = studentSession?.user?.id
  if (!sessionUserId) {
    return { ok: false as const, status: 401, error: 'Login required' }
  }

  const user = await prisma.user.findUnique({
    where: { id: sessionUserId },
    select: { id: true, role: true, active: true },
  })
  if (!user?.active) {
    return { ok: false as const, status: 401, error: 'Login required' }
  }

  if (user.role === 'admin') return { ok: true as const, lesson }
  if (user.role !== 'student') return { ok: false as const, status: 403, error: 'Not enrolled' }

  const enrollment = await prisma.enrollment.findUnique({
    where: { userId_courseId: { userId: user.id, courseId: lesson.courseId } },
    select: { id: true },
  })
  if (!enrollment) return { ok: false as const, status: 403, error: 'Not enrolled' }

  if (lesson.course.price > 0) {
    const verifiedPayment = await prisma.payment.findFirst({
      where: { userId: user.id, courseId: lesson.courseId, status: 'completed' },
      select: { id: true },
    })
    if (!verifiedPayment) return { ok: false as const, status: 403, error: 'Not enrolled' }
  }

  return { ok: true as const, lesson }
}
