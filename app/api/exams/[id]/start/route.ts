import { ExamAttemptStatus, Prisma } from '@prisma/client'
import { z } from 'zod'
import { consumeAuthRateLimit, getClientIp } from '@/lib/auth-rate-limit'
import {
  examJson,
  finalizeExamAttempt,
  getAttemptDeadline,
  getExamAccess,
  getExamActor,
  isPastExamGracePeriod,
  isSameOriginJsonRequest,
  orderExamQuestions,
} from '@/lib/exams'
import { prisma } from '@/lib/prisma'

const idSchema = z.string().min(1).max(64)
const oneHour = 60 * 60 * 1000

function safeQuestions<T extends {
  id: string
  type: string
  text: string
  marks: number
  options: { id: string; text: string }[]
}>(questions: T[], attemptId: string, shuffle: boolean) {
  return orderExamQuestions(questions, attemptId, shuffle).map((question) => ({
    id: question.id,
    type: question.type,
    text: question.text,
    marks: question.marks,
    options: question.options.map((option) => ({ id: option.id, text: option.text })),
  }))
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!isSameOriginJsonRequest(request)) return examJson({ error: 'Invalid request origin or content type.' }, 403)

  const { id: examId } = await context.params
  if (!idSchema.safeParse(examId).success) return examJson({ error: 'Exam not found.' }, 404)

  const actor = await getExamActor()
  if (!actor) return examJson({ error: 'Sign in to take this exam.' }, 401)

  try {
    const [userAllowed, ipAllowed] = await Promise.all([
      consumeAuthRateLimit({
        action: 'start-exam-user',
        key: `${actor.id}:${examId}`,
        limit: 10,
        windowMs: oneHour,
      }),
      consumeAuthRateLimit({
        action: 'start-exam-ip',
        key: getClientIp(request),
        limit: 30,
        windowMs: oneHour,
      }),
    ])
    if (!userAllowed || !ipAllowed) {
      return examJson({ error: 'Too many exam start requests. Please try again later.' }, 429)
    }
  } catch (error) {
    console.error('Exam start rate limit failed.', error)
    return examJson({ error: 'Could not start the exam. Please try again.' }, 503)
  }

  const access = await getExamAccess(examId, actor)
  if (!access.ok) return examJson({ error: access.error }, access.status)
  if (!access.unlocked) {
    const activeAttempt = await prisma.examAttempt.findFirst({
      where: { examId, userId: actor.id, status: ExamAttemptStatus.in_progress },
      select: { id: true },
    })
    if (!activeAttempt) {
      return examJson({
        error: 'Complete all lessons in this module before starting the exam.',
        incompleteLessonCount: access.incompleteLessonCount,
      }, 403)
    }
  }

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const currentExam = await transaction.exam.findUnique({
        where: { id: examId },
        select: {
          id: true,
          published: true,
          maxAttempts: true,
          durationMin: true,
          shuffleQuestions: true,
          questions: {
            select: {
              id: true,
              position: true,
              type: true,
              text: true,
              marks: true,
              options: { select: { id: true, text: true }, orderBy: { position: 'asc' } },
            },
            orderBy: { position: 'asc' },
          },
        },
      })
      if (!currentExam || (actor.role === 'student' && !currentExam.published)) {
        return { kind: 'missing' as const }
      }

      const activeAttempt = await transaction.examAttempt.findFirst({
        where: { examId, userId: actor.id, status: ExamAttemptStatus.in_progress },
        select: {
          id: true,
          startedAt: true,
          status: true,
          answers: { select: { questionId: true, selectedOptionIds: true, writtenText: true } },
        },
      })
      if (activeAttempt) return { kind: 'active' as const, attempt: activeAttempt, exam: currentExam }

      const attemptsUsed = await transaction.examAttempt.count({ where: { examId, userId: actor.id } })
      if (attemptsUsed >= currentExam.maxAttempts) {
        const latestAttempt = await transaction.examAttempt.findFirst({
          where: { examId, userId: actor.id },
          orderBy: { startedAt: 'desc' },
          select: { id: true },
        })
        return { kind: 'limit' as const, latestAttemptId: latestAttempt?.id ?? null }
      }

      const attempt = await transaction.examAttempt.create({
        data: {
          examId,
          userId: actor.id,
          maxScore: currentExam.questions.reduce((total, question) => total + question.marks, 0),
          answers: {
            create: currentExam.questions.map((question) => ({
              questionId: question.id,
              selectedOptionIds: [],
              writtenText: null,
            })),
          },
        },
        select: {
          id: true,
          startedAt: true,
          status: true,
          answers: { select: { questionId: true, selectedOptionIds: true, writtenText: true } },
        },
      })
      return { kind: 'started' as const, attempt, exam: currentExam }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (result.kind === 'missing') return examJson({ error: 'Exam not found.' }, 404)
    if (result.kind === 'limit') {
      return examJson({
        error: 'You have used all attempts for this exam.',
        latestAttemptId: result.latestAttemptId,
      }, 409)
    }

    let status = result.attempt.status
    const expired = status === ExamAttemptStatus.in_progress
      && isPastExamGracePeriod(result.attempt.startedAt, result.exam.durationMin)

    if (expired) {
      const finalized = await finalizeExamAttempt(result.attempt.id, actor.id)
      if (finalized) {
        status = finalized.status
      }
    }

    return examJson({
      attemptId: result.attempt.id,
      status,
      startedAt: result.attempt.startedAt.toISOString(),
      deadlineAt: getAttemptDeadline(result.attempt.startedAt, result.exam.durationMin)?.toISOString() ?? null,
      expired,
      questions: safeQuestions(result.exam.questions, result.attempt.id, result.exam.shuffleQuestions),
      answers: result.attempt.answers.map((answer) => ({
        questionId: answer.questionId,
        selectedOptionIds: answer.selectedOptionIds,
        writtenText: answer.writtenText,
      })),
    })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      return examJson({ error: 'The exam changed while starting. Please try again.' }, 409)
    }
    console.error('Could not start exam.', error)
    return examJson({ error: 'Could not start the exam. Please try again.' }, 500)
  }
}
