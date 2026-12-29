import { notFound, redirect } from 'next/navigation'
import { ExamAttemptStatus } from '@prisma/client'
import { z } from 'zod'
import { ExamAttemptClient, type ExamAttemptPageData } from '@/components/learnhub/exam-attempt-client'
import { getExamActor, getAttemptDeadline, isPastExamGracePeriod, finalizeExamAttempt, orderExamQuestions } from '@/lib/exams'
import { prisma } from '@/lib/prisma'
import { SiteHeader } from './site-header'

async function findOwnedAttempt(attemptId: string, userId: string) {
  return prisma.examAttempt.findFirst({
    where: { id: attemptId, userId },
    include: {
      exam: {
        include: {
          module: { select: { course: { select: { slug: true } } } },
          questions: {
            include: { options: { orderBy: { position: 'asc' } } },
            orderBy: { position: 'asc' },
          },
        },
      },
      answers: true,
    },
  })
}

export async function ExamAttemptServer({ attemptId }: { attemptId: string }) {
  if (!z.string().min(1).max(64).safeParse(attemptId).success) notFound()
  const actor = await getExamActor()
  if (!actor) redirect('/login')

  let attempt = await findOwnedAttempt(attemptId, actor.id)
  if (!attempt) notFound()

  if (
    attempt.status === ExamAttemptStatus.in_progress
    && isPastExamGracePeriod(attempt.startedAt, attempt.exam.durationMin)
  ) {
    await finalizeExamAttempt(attempt.id, actor.id)
    attempt = await findOwnedAttempt(attemptId, actor.id)
    if (!attempt) notFound()
  }

  const questionOrder = orderExamQuestions(attempt.exam.questions, attempt.id, attempt.exam.shuffleQuestions)
  const writtenQuestionCount = questionOrder.filter((question) => question.type === 'written').length
  const mcqMaxScore = questionOrder.reduce((total, question) => (
    question.type === 'written' ? total : total + question.marks
  ), 0)
  const isSubmitted = attempt.status !== ExamAttemptStatus.in_progress
  const attempts = isSubmitted
    ? await prisma.examAttempt.findMany({
        where: { examId: attempt.examId, userId: actor.id },
        select: { status: true },
      })
    : []
  const attemptsExhausted = attempts.length >= attempt.exam.maxAttempts
    && attempts.every((item) => item.status !== ExamAttemptStatus.in_progress)
  const revealAllowed = isSubmitted && (
    attempt.exam.revealAnswers === 'after_submit'
    || (attempt.exam.revealAnswers === 'after_last_attempt' && attemptsExhausted)
  )

  const examData = {
    title: attempt.exam.title,
    description: attempt.exam.description,
    courseSlug: attempt.exam.module.course.slug,
    durationMin: attempt.exam.durationMin,
    passPercent: attempt.exam.passPercent,
  }

  let pageData: ExamAttemptPageData
  if (attempt.status === ExamAttemptStatus.in_progress) {
    const answers = new Map(attempt.answers.map((answer) => [answer.questionId, answer]))
    pageData = {
      exam: examData,
      mode: 'taking',
      attempt: {
        id: attempt.id,
        status: ExamAttemptStatus.in_progress,
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: null,
      },
      deadlineAt: getAttemptDeadline(attempt.startedAt, attempt.exam.durationMin)?.toISOString() ?? null,
      questions: questionOrder.map((question) => ({
        id: question.id,
        type: question.type,
        text: question.text,
        marks: question.marks,
        options: question.options.map((option) => ({ id: option.id, text: option.text })),
      })),
      answers: questionOrder.map((question) => {
        const answer = answers.get(question.id)
        const validOptions = new Set(question.options.map((option) => option.id))
        const selectedOptionIds = answer?.selectedOptionIds
        return {
          questionId: question.id,
          selectedOptionIds: Array.isArray(selectedOptionIds)
            ? selectedOptionIds.filter((id): id is string => typeof id === 'string' && validOptions.has(id))
            : [],
          writtenText: answer?.writtenText ?? null,
        }
      }),
    }
  } else {
    const review = revealAllowed
      ? (() => {
          const answers = new Map(attempt.answers.map((answer) => [answer.questionId, answer]))
          return questionOrder.map((question) => {
            const answer = answers.get(question.id)
            const selectedIds = new Set(
              Array.isArray(answer?.selectedOptionIds)
                ? answer.selectedOptionIds.filter((id): id is string => typeof id === 'string')
                : [],
            )
            return {
              id: question.id,
              type: question.type,
              text: question.text,
              marks: question.marks,
              explanation: question.explanation,
              writtenText: answer?.writtenText ?? null,
              options: question.options.map((option) => ({
                id: option.id,
                text: option.text,
                isCorrect: option.isCorrect,
                selected: selectedIds.has(option.id),
              })),
            }
          })
        })()
      : undefined
    const passed = attempt.status === ExamAttemptStatus.graded && attempt.totalScore !== null
      ? (attempt.totalScore / Math.max(attempt.maxScore, 1)) * 100 >= attempt.exam.passPercent
      : null
    pageData = {
      exam: examData,
      mode: 'result',
      attempt: {
        id: attempt.id,
        status: attempt.status,
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        mcqScore: attempt.mcqScore,
        writtenScore: attempt.writtenScore,
        totalScore: attempt.totalScore,
        maxScore: attempt.maxScore,
      },
      revealAllowed,
      writtenQuestionCount,
      mcqMaxScore,
      passed,
      ...(review === undefined ? {} : { review }),
    }
  }

  return <><SiteHeader /><ExamAttemptClient data={pageData} /></>
}
