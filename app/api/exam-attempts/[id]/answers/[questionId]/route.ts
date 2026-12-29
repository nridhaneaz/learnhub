import { ExamAttemptStatus, Prisma } from '@prisma/client'
import { z } from 'zod'
import {
  examJson,
  finalizeExamAttempt,
  getExamActor,
  isPastExamGracePeriod,
  isSameOriginJsonRequest,
} from '@/lib/exams'
import { prisma } from '@/lib/prisma'

const idSchema = z.string().min(1).max(64)
const answerSchema = z.object({
  selectedOptionIds: z.array(z.string().min(1).max(64)).max(20),
  writtenText: z.string().max(5000).nullable(),
}).strict()

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string; questionId: string }> },
) {
  if (!isSameOriginJsonRequest(request)) return examJson({ error: 'Invalid request origin or content type.' }, 403)

  const { id: attemptId, questionId } = await context.params
  if (!idSchema.safeParse(attemptId).success || !idSchema.safeParse(questionId).success) {
    return examJson({ error: 'Attempt or question not found.' }, 404)
  }

  const actor = await getExamActor()
  if (!actor) return examJson({ error: 'Sign in to save exam answers.' }, 401)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return examJson({ error: 'Invalid request body.' }, 400)
  }
  const parsed = answerSchema.safeParse(body)
  if (!parsed.success) return examJson({ error: 'Enter a valid exam answer.' }, 400)

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const attempt = await transaction.examAttempt.findFirst({
        where: { id: attemptId, userId: actor.id },
        select: {
          id: true,
          status: true,
          startedAt: true,
          exam: {
            select: {
              durationMin: true,
              questions: {
                where: { id: questionId },
                select: { id: true, type: true },
              },
            },
          },
        },
      })
      if (!attempt) return { kind: 'missing' as const }
      if (attempt.status !== ExamAttemptStatus.in_progress) return { kind: 'closed' as const }
      if (isPastExamGracePeriod(attempt.startedAt, attempt.exam.durationMin)) return { kind: 'expired' as const }

      const question = attempt.exam.questions[0]
      if (!question) return { kind: 'missing' as const }

      const uniqueIds = [...new Set(parsed.data.selectedOptionIds)]
      const ownedOptions = question.type === 'written'
        ? []
        : await transaction.examOption.findMany({
            where: { questionId: question.id, id: { in: uniqueIds } },
            select: { id: true },
          })
      const ownedOptionIds = new Set(ownedOptions.map((option) => option.id))
      const selectedOptionIds = uniqueIds.filter((id) => ownedOptionIds.has(id))
      if (question.type === 'single' && selectedOptionIds.length > 1) {
        return { kind: 'invalid' as const }
      }

      const answerData = {
        selectedOptionIds,
        writtenText: question.type === 'written' ? parsed.data.writtenText : null,
      }
      await transaction.examAnswer.upsert({
        where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
        create: {
          attemptId: attempt.id,
          questionId: question.id,
          ...answerData,
        },
        update: answerData,
      })
      return { kind: 'saved' as const }
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    if (result.kind === 'missing') return examJson({ error: 'Attempt or question not found.' }, 404)
    if (result.kind === 'closed') return examJson({ error: 'This exam attempt is already submitted.' }, 409)
    if (result.kind === 'invalid') return examJson({ error: 'Answer type does not match this question.' }, 400)
    if (result.kind === 'expired') {
      await finalizeExamAttempt(attemptId, actor.id)
      return examJson({ error: 'The exam time expired. Saved answers have been submitted.' }, 409)
    }

    return examJson({ saved: true })
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2034') {
      const attempt = await prisma.examAttempt.findFirst({
        where: { id: attemptId, userId: actor.id },
        select: { id: true, status: true, startedAt: true, exam: { select: { durationMin: true } } },
      })
      if (attempt && attempt.status === ExamAttemptStatus.in_progress && isPastExamGracePeriod(attempt.startedAt, attempt.exam.durationMin)) {
        await finalizeExamAttempt(attemptId, actor.id)
        return examJson({ error: 'The exam time expired. Saved answers have been submitted.' }, 409)
      }
      return examJson({ error: 'The attempt changed while saving. Please retry.' }, 409)
    }
    console.error('Could not save exam answer.', error)
    return examJson({ error: 'Could not save the answer. Please try again.' }, 500)
  }
}
