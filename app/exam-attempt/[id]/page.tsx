import { ExamAttemptServer } from '@/components/learnhub/exam-attempt-server'

export const dynamic = 'force-dynamic'

export default async function ExamAttemptRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ExamAttemptServer attemptId={id} />
}
