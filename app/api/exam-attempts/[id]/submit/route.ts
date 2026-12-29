import { ExamAttemptStatus } from '@prisma/client'
import { z } from 'zod'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import {
  examJson,
  ExamDeadlinePassedError,
  finalizeExamAttempt,
  getExamActor,
  isPastExamGracePeriod,
  isSameOriginJsonRequest,
} from '@/lib/exams'
import { prisma } from '@/lib/prisma'

const idSchema = z.string().min(1).max(64)
const requestSchema = z.object({}).strict()
const oneHour = 60 * 60 * 1000

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return examJson({ error: 'Invalid request origin or content type.' }, 403)

  const { id: attemptId } = await context.params
  if (!idSchema.safeParse(attemptId).success) return examJson({ error: 'Attempt not found.' }, 404)

  const actor = await getExamActor()
  if (!actor) return examJson({ error: 'Sign in to submit this exam.' }, 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return examJson({ error: 'Invalid request body.' }, 400)
  }
  if (!requestSchema.safeParse(body).success) {
    return examJson({ error: 'Submission cannot include scores or grading data.' }, 400)
  }

  try {
    const [userAllowed, ipAllowed] = await Promise.all([
      consumeAuthRateLimit({
        action: 'submit-exam-user',
        key: `${actor.id}:${attemptId}`,
        limit: 20,
        windowMs: oneHour,
      }),
      consumeAuthRateLimit({
        action: 'submit-exam-ip',
        key: getClientIp(request),
        limit: 40,
        windowMs: oneHour,
      }),
    ])
    if (!userAllowed || !ipAllowed) {
      return examJson({ error: 'Too many exam submission requests. Please try again later.' }, 429)
    }
  } catch (error) {
    console.error('Exam submission rate limit failed.', error)
    return examJson({ error: 'Could not submit the exam. Please try again.' }, 503)
  }

  const attempt = await prisma.examAttempt.findFirst({
    where: { id: attemptId, userId: actor.id },
    select: {
      id: true,
      status: true,
      startedAt: true,
      exam: { select: { durationMin: true } },
    },
  })
  if (!attempt) return examJson({ error: 'Attempt not found.' }, 404)

  try {
    if (
      attempt.status === ExamAttemptStatus.in_progress
      && isPastExamGracePeriod(attempt.startedAt, attempt.exam.durationMin)
    ) {
      const finalized = await finalizeExamAttempt(attemptId, actor.id)
      if (!finalized) return examJson({ error: 'Attempt not found.' }, 404)
      return examJson({
        error: 'The exam time expired. Saved answers have been submitted.',
        submitted: true,
        status: finalized.status,
      }, 409)
    }

    let finalized
    try {
      finalized = await finalizeExamAttempt(attemptId, actor.id, true)
    } catch (error) {
      if (!(error instanceof ExamDeadlinePassedError)) throw error
      finalized = await finalizeExamAttempt(attemptId, actor.id)
      if (!finalized) return examJson({ error: 'Attempt not found.' }, 404)
      return examJson({
        error: 'The exam time expired. Saved answers have been submitted.',
        submitted: true,
        status: finalized.status,
      }, 409)
    }
    if (!finalized) return examJson({ error: 'Attempt not found.' }, 404)
    return examJson({ submitted: true, status: finalized.status })
  } catch (error) {
    console.error('Could not submit exam attempt.', error)
    return examJson({ error: 'Could not submit the exam. Please try again.' }, 500)
  }
}
