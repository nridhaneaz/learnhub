import 'server-only'

import { createHash } from 'node:crypto'
import { ExamAttemptStatus, Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { getCurrentAdminDatabaseUser, getCurrentDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

export const examGracePeriodMs = 15_000

export type ExamActor = { id: string; role: 'student' | 'admin' }

export async function getExamActor(): Promise<ExamActor | null> {
  const student = await getCurrentDatabaseUser()
  if (student) return { id: student.id, role: 'student' }

  const admin = await getCurrentAdminDatabaseUser()
  if (admin) return { id: admin.id, role: 'admin' }
  return null
}

export function examJson(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

export function isSameOriginJsonRequest(request: Request) {
  const contentType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  const origin = request.headers.get('origin')
  if (contentType !== 'application/json' || !origin) return false

  try {
    return new URL(origin).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

export async function getExamAccess(examId: string, actor: ExamActor) {
  const exam = await prisma.exam.findUnique({
    where: { id: examId },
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
      module: {
        select: {
          id: true,
          title: true,
          lessons: {
            select: {
              id: true,
              progress: { where: { userId: actor.id }, select: { id: true } },
            },
            orderBy: { position: 'asc' },
          },
          course: { select: { id: true, published: true, price: true } },
        },
      },
      questions: {
        select: {
          id: true,
          position: true,
          type: true,
          text: true,
          marks: true,
          explanation: true,
          options: {
            select: { id: true, position: true, text: true, isCorrect: true },
            orderBy: { position: 'asc' },
          },
        },
        orderBy: { position: 'asc' },
      },
    },
  })

  if (!exam || (actor.role === 'student' && (!exam.published || !exam.module.course.published))) {
    return { ok: false as const, status: 404, error: 'Exam not found.' }
  }

  if (actor.role === 'student') {
    const enrollment = await prisma.enrollment.findUnique({
      where: { userId_courseId: { userId: actor.id, courseId: exam.module.course.id } },
      select: { id: true },
    })
    if (!enrollment) return { ok: false as const, status: 404, error: 'Exam not found.' }

    if (exam.module.course.price > 0) {
      const verifiedPayment = await prisma.payment.findFirst({
        where: { userId: actor.id, courseId: exam.module.course.id, status: 'completed' },
        select: { id: true },
      })
      if (!verifiedPayment) return { ok: false as const, status: 404, error: 'Exam not found.' }
    }
  }

  const incompleteLessonCount = exam.module.lessons.filter((lesson) => lesson.progress.length === 0).length
  return {
    ok: true as const,
    exam,
    incompleteLessonCount,
    unlocked: actor.role === 'admin' || incompleteLessonCount === 0,
  }
}

export function orderExamQuestions<T extends { id: string }>(questions: T[], attemptId: string, shuffle: boolean) {
  if (!shuffle) return questions
  return [...questions].sort((left, right) => {
    const leftHash = createHash('sha256').update(`${attemptId}:${left.id}`).digest('hex')
    const rightHash = createHash('sha256').update(`${attemptId}:${right.id}`).digest('hex')
    return leftHash.localeCompare(rightHash)
  })
}

export function getAttemptDeadline(startedAt: Date, durationMin: number | null) {
  return durationMin === null ? null : new Date(startedAt.getTime() + durationMin * 60_000)
}

export function isPastExamGracePeriod(startedAt: Date, durationMin: number | null, now = new Date()) {
  const deadline = getAttemptDeadline(startedAt, durationMin)
  return deadline !== null && now.getTime() > deadline.getTime() + examGracePeriodMs
}

function storedOptionIds(value: Prisma.JsonValue) {
  return Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []
}

export type ExamAttemptSummary = {
  id: string
  examId: string
  status: ExamAttemptStatus
  startedAt: Date
  submittedAt: Date | null
  mcqScore: number | null
  writtenScore: number | null
  totalScore: number | null
  maxScore: number
}

export class ExamDeadlinePassedError extends Error {}

export async function finalizeExamAttempt(
  attemptId: string,
  userId: string,
  enforceDeadline = false,
): Promise<ExamAttemptSummary | null> {
  const finalize = async () => prisma.$transaction(async (transaction) => {
    const attempt = await transaction.examAttempt.findFirst({
      where: { id: attemptId, userId },
      include: {
        exam: {
          include: {
            questions: { include: { options: true }, orderBy: { position: 'asc' } },
          },
        },
        answers: true,
      },
    })
    if (!attempt) return null
    if (attempt.status !== ExamAttemptStatus.in_progress) {
      return {
        id: attempt.id,
        examId: attempt.examId,
        status: attempt.status,
        startedAt: attempt.startedAt,
        submittedAt: attempt.submittedAt,
        mcqScore: attempt.mcqScore,
        writtenScore: attempt.writtenScore,
        totalScore: attempt.totalScore,
        maxScore: attempt.maxScore,
      }
    }
    if (enforceDeadline && isPastExamGracePeriod(attempt.startedAt, attempt.exam.durationMin)) {
      throw new ExamDeadlinePassedError()
    }

    const answersByQuestion = new Map(attempt.answers.map((answer) => [answer.questionId, answer]))
    let mcqScore = 0
    let hasWrittenQuestions = false

    for (const question of attempt.exam.questions) {
      const answer = answersByQuestion.get(question.id)
      const selectedIds = [...new Set(storedOptionIds(answer?.selectedOptionIds ?? []))]
        .filter((id) => question.options.some((option) => option.id === id))
      const isWritten = question.type === 'written'
      if (isWritten) hasWrittenQuestions = true

      const correctIds = question.options.filter((option) => option.isCorrect).map((option) => option.id)
      const isCorrect = !isWritten
        && correctIds.length > 0
        && selectedIds.length === correctIds.length
        && correctIds.every((id) => selectedIds.includes(id))
      const awardedMarks = isWritten ? null : isCorrect ? question.marks : 0
      if (awardedMarks !== null) mcqScore += awardedMarks

      const answerData = {
        selectedOptionIds: selectedIds,
        isCorrect: isWritten ? null : isCorrect,
        awardedMarks,
      }
      if (answer) {
        await transaction.examAnswer.update({ where: { id: answer.id }, data: answerData })
      } else {
        await transaction.examAnswer.create({
          data: {
            attemptId: attempt.id,
            questionId: question.id,
            selectedOptionIds: selectedIds,
            isCorrect: isWritten ? null : isCorrect,
            awardedMarks,
          },
        })
      }
    }

    const status = hasWrittenQuestions ? ExamAttemptStatus.submitted : ExamAttemptStatus.graded
    const writtenScore = hasWrittenQuestions ? null : 0
    const totalScore = hasWrittenQuestions ? null : mcqScore
    const submittedAt = new Date()
    const updated = await transaction.examAttempt.updateMany({
      where: { id: attempt.id, userId, status: ExamAttemptStatus.in_progress },
      data: { status, submittedAt, mcqScore, writtenScore, totalScore },
    })
    if (updated.count !== 1) throw new ConcurrentExamSubmissionError()

    return {
      id: attempt.id,
      examId: attempt.examId,
      status,
      startedAt: attempt.startedAt,
      submittedAt,
      mcqScore,
      writtenScore,
      totalScore,
      maxScore: attempt.maxScore,
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

  try {
    return await finalize()
  } catch (error) {
    const isRetryable = error instanceof ConcurrentExamSubmissionError
      || (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034')
    if (!isRetryable) throw error

    const current = await prisma.examAttempt.findFirst({
      where: { id: attemptId, userId },
      select: {
        id: true,
        examId: true,
        status: true,
        startedAt: true,
        submittedAt: true,
        mcqScore: true,
        writtenScore: true,
        totalScore: true,
        maxScore: true,
      },
    })
    if (current && current.status !== ExamAttemptStatus.in_progress) return current
    if (error instanceof ConcurrentExamSubmissionError) return await finalize()
    throw error
  }
}

class ConcurrentExamSubmissionError extends Error {}
