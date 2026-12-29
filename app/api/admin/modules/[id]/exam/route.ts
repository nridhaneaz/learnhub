import { Prisma } from '@prisma/client'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentAdminDatabaseUser } from '@/lib/auth-guards'
import { prisma } from '@/lib/prisma'

const idSchema = z.string().min(1).max(64)
const optionSchema = z.object({
  text: z.string().trim().min(1).max(1000),
  isCorrect: z.boolean(),
}).strict()
const questionSchema = z.object({
  type: z.enum(['single', 'multi', 'written']),
  text: z.string().trim().min(1).max(5000),
  marks: z.number().int().min(1).max(10000),
  explanation: z.string().trim().max(3000).nullable(),
  options: z.array(optionSchema).max(20),
}).strict().superRefine((question, context) => {
  if (question.type === 'written') {
    if (question.options.length) {
      context.addIssue({ code: 'custom', message: 'Written questions cannot have options.' })
    }
    return
  }

  if (question.options.length < 2) {
    context.addIssue({ code: 'custom', message: 'Multiple-choice questions need at least two options.' })
  }
  const correctCount = question.options.filter((option) => option.isCorrect).length
  if (question.type === 'single' && correctCount !== 1) {
    context.addIssue({ code: 'custom', message: 'Single-answer questions need exactly one correct option.' })
  }
  if (question.type === 'multi' && correctCount < 1) {
    context.addIssue({ code: 'custom', message: 'Select at least one correct option.' })
  }
})
const examSchema = z.object({
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().min(1).max(5000),
  durationMin: z.number().int().min(1).max(1440).nullable(),
  passPercent: z.number().int().min(0).max(100),
  maxAttempts: z.number().int().min(1).max(100),
  revealAnswers: z.enum(['after_submit', 'after_last_attempt', 'never']),
  shuffleQuestions: z.boolean(),
  published: z.boolean(),
  questions: z.array(questionSchema).min(1).max(100),
}).strict()

function json(data: Record<string, unknown>, status = 200) {
  return NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
}

async function adminDeniedResponse(request: Request) {
  const user = await getCurrentAdminDatabaseUser()
  if (!user) return json({ error: 'Admin sign-in required.' }, 401)
  if (!user.active || user.role !== 'admin') return json({ error: 'Admin access required.' }, 403)

  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).host !== new URL(request.url).host) {
        return json({ error: 'Invalid request origin.' }, 403)
      }
    } catch {
      return json({ error: 'Invalid request origin.' }, 403)
    }
  }

  return null
}

async function createQuestions(
  transaction: Prisma.TransactionClient,
  examId: string,
  questions: z.infer<typeof examSchema>['questions'],
) {
  for (const [index, question] of questions.entries()) {
    await transaction.examQuestion.create({
      data: {
        examId,
        position: index + 1,
        type: question.type,
        text: question.text,
        marks: question.marks,
        explanation: question.explanation || null,
        options: {
          create: question.options.map((option, optionIndex) => ({
            position: optionIndex + 1,
            text: option.text,
            isCorrect: option.isCorrect,
          })),
        },
      },
    })
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { id: moduleId } = await context.params
  if (!idSchema.safeParse(moduleId).success) return json({ error: 'Invalid module.' }, 400)

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid request body.' }, 400)
  }
  const parsed = examSchema.safeParse(body)
  if (!parsed.success) {
    return json({ error: parsed.error.issues[0]?.message ?? 'Enter valid exam details.' }, 400)
  }

  const { questions, ...examData } = parsed.data
  try {
    const examId = await prisma.$transaction(async (transaction) => {
      const module = await transaction.courseModule.findUnique({
        where: { id: moduleId },
        select: { id: true, exam: { select: { id: true } } },
      })
      if (!module) throw new ExamModuleMissingError()

      if (module.exam) {
        const attemptCount = await transaction.examAttempt.count({ where: { examId: module.exam.id } })
        if (attemptCount > 0) throw new ExamHasAttemptsError()

        await transaction.exam.update({ where: { id: module.exam.id }, data: examData })
        await transaction.examQuestion.deleteMany({ where: { examId: module.exam.id } })
        await createQuestions(transaction, module.exam.id, questions)
        return module.exam.id
      }

      const exam = await transaction.exam.create({
        data: {
          ...examData,
          moduleId,
        },
        select: { id: true },
      })
      await createQuestions(transaction, exam.id, questions)
      return exam.id
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })

    return json({ saved: true, examId }, 200)
  } catch (error) {
    if (error instanceof ExamModuleMissingError) return json({ error: 'Module not found.' }, 404)
    if (error instanceof ExamHasAttemptsError) {
      return json({ error: 'This exam cannot be edited after a student has started an attempt.' }, 409)
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return json({ error: 'This module already has an exam.' }, 409)
    }
    console.error('Could not save module exam.', error)
    return json({ error: 'Could not save the exam.' }, 500)
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const denied = await adminDeniedResponse(request)
  if (denied) return denied

  const { id: moduleId } = await context.params
  if (!idSchema.safeParse(moduleId).success) return json({ error: 'Invalid module.' }, 400)

  try {
    const result = await prisma.$transaction(async (transaction) => {
      const exam = await transaction.exam.findUnique({
        where: { moduleId },
        select: { id: true },
      })
      if (!exam) return 'missing' as const

      const attemptCount = await transaction.examAttempt.count({ where: { examId: exam.id } })
      if (attemptCount > 0) return 'attempts' as const

      await transaction.exam.delete({ where: { id: exam.id } })
      return 'deleted' as const
    })
    if (result === 'missing') return json({ error: 'Exam not found.' }, 404)
    if (result === 'attempts') {
      return json({ error: 'This exam cannot be deleted after a student has started an attempt.' }, 409)
    }
    return json({ deleted: true })
  } catch (error) {
    console.error('Could not delete module exam.', error)
    return json({ error: 'Could not delete the exam.' }, 500)
  }
}

class ExamModuleMissingError extends Error {}
class ExamHasAttemptsError extends Error {}
