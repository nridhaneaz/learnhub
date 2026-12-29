'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, X } from 'lucide-react'

type SafeQuestion = {
  id: string
  type: 'single' | 'multi' | 'written'
  text: string
  marks: number
  options: { id: string; text: string }[]
}

type ReviewQuestion = {
  id: string
  type: 'single' | 'multi' | 'written'
  text: string
  marks: number
  explanation: string | null
  writtenText: string | null
  options: { id: string; text: string; isCorrect: boolean; selected: boolean }[]
}

type ExamPageExam = {
  title: string
  description: string
  courseSlug: string
  durationMin: number | null
  passPercent: number
}

export type ExamAttemptPageData =
  | {
      mode: 'taking'
      exam: ExamPageExam
      attempt: { id: string; status: 'in_progress'; startedAt: string; submittedAt: null }
      questions: SafeQuestion[]
      answers: { questionId: string; selectedOptionIds: string[]; writtenText: string | null }[]
      deadlineAt: string | null
    }
  | {
      mode: 'result'
      exam: ExamPageExam
      attempt: {
        id: string
        status: 'submitted' | 'graded'
        startedAt: string
        submittedAt: string | null
        mcqScore: number | null
        writtenScore: number | null
        totalScore: number | null
        maxScore: number
      }
      revealAllowed: boolean
      writtenQuestionCount: number
      mcqMaxScore: number
      passed: boolean | null
      review?: ReviewQuestion[]
    }

type AnswerDraft = { selectedOptionIds: string[]; writtenText: string | null }

function messageFromError(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

function formatTime(seconds: number) {
  const minutes = Math.floor(seconds / 60)
  const remaining = seconds % 60
  return `${String(minutes).padStart(2, '0')}:${String(remaining).padStart(2, '0')}`
}

export function ExamAttemptClient({ data }: { data: ExamAttemptPageData }) {
  if (data.mode === 'result') return <ExamResult data={data} />
  return <ExamRunner data={data} />
}

function ExamRunner({ data }: { data: Extract<ExamAttemptPageData, { mode: 'taking' }> }) {
  const router = useRouter()
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answers, setAnswers] = useState<Record<string, AnswerDraft>>(() => Object.fromEntries(
    data.questions.map((question) => {
      const saved = data.answers.find((answer) => answer.questionId === question.id)
      const validIds = new Set(question.options.map((option) => option.id))
      return [question.id, {
        selectedOptionIds: (saved?.selectedOptionIds ?? []).filter((id) => validIds.has(id)),
        writtenText: saved?.writtenText ?? null,
      }]
    }),
  ))
  const [now, setNow] = useState(0)
  const [timerReady, setTimerReady] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const saveQueue = useRef<Promise<void>>(Promise.resolve())
  const activeSaveCount = useRef(0)
  const savedAnswers = useRef(new Map(data.answers.map((answer) => [
    answer.questionId,
    JSON.stringify({ selectedOptionIds: answer.selectedOptionIds, writtenText: answer.writtenText }),
  ])))
  const autoSubmitStarted = useRef(false)
  const questions = data.questions
  const question = questions[currentIndex]
  const currentAnswer = question ? answers[question.id] : undefined
  const deadlineMs = data.deadlineAt ? new Date(data.deadlineAt).getTime() : null
  const remainingSeconds = deadlineMs === null ? null : Math.max(0, Math.ceil((deadlineMs - now) / 1000))

  const savePendingAnswers = useCallback(async () => {
    const save = async () => {
      activeSaveCount.current += 1
      setIsSaving(true)
      try {
        for (const item of questions) {
          const answer = answers[item.id] ?? { selectedOptionIds: [], writtenText: null }
          const encoded = JSON.stringify(answer)
          if (savedAnswers.current.get(item.id) === encoded) continue

          const response = await fetch(`/api/exam-attempts/${encodeURIComponent(data.attempt.id)}/answers/${encodeURIComponent(item.id)}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(answer),
          })
          const result: { error?: string } = await response.json()
          if (!response.ok) throw new Error(result.error ?? 'Could not save your answer.')
          savedAnswers.current.set(item.id, encoded)
        }
        setError('')
      } finally {
        activeSaveCount.current -= 1
        setIsSaving(activeSaveCount.current > 0)
      }
    }
    const pending = saveQueue.current.then(save, save)
    saveQueue.current = pending.catch(() => {})
    return pending
  }, [answers, data.attempt.id, questions])

  useEffect(() => {
    if (isSubmitting) return
    const timer = window.setTimeout(() => {
      void savePendingAnswers().catch((saveError: unknown) => {
        setError(messageFromError(saveError, 'Could not autosave your answers.'))
      })
    }, 500)
    return () => window.clearTimeout(timer)
  }, [answers, isSubmitting, savePendingAnswers])

  useEffect(() => {
    if (deadlineMs === null) return
    setNow(Date.now())
    setTimerReady(true)
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [deadlineMs])

  const submit = useCallback(async (confirmSubmission: boolean, automatic = false) => {
    if (isSubmitting) return
    if (confirmSubmission && !window.confirm('Submit your exam now? You will not be able to change your answers.')) return

    setIsSubmitting(true)
    setError('')
    try {
      try {
        await savePendingAnswers()
      } catch (saveError) {
        if (!automatic) throw saveError
      }

      const response = await fetch(`/api/exam-attempts/${encodeURIComponent(data.attempt.id)}/submit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const result: { error?: string; submitted?: boolean } = await response.json()
      if (!response.ok && !result.submitted) throw new Error(result.error ?? 'Could not submit the exam.')
      router.refresh()
    } catch (submitError) {
      setError(messageFromError(submitError, 'Could not submit the exam. Please try again.'))
    } finally {
      setIsSubmitting(false)
    }
  }, [data.attempt.id, isSubmitting, router, savePendingAnswers])

  useEffect(() => {
    if (
      timerReady
      && remainingSeconds === 0
      && !autoSubmitStarted.current
    ) {
      autoSubmitStarted.current = true
      void submit(false, true)
    }
  }, [remainingSeconds, submit, timerReady])

  const updateAnswer = (questionId: string, update: (answer: AnswerDraft) => AnswerDraft) => {
    setAnswers((current) => ({
      ...current,
      [questionId]: update(current[questionId] ?? { selectedOptionIds: [], writtenText: null }),
    }))
  }

  if (!question || !currentAnswer) {
    return <main className="exam-page"><p role="alert">This exam does not have any available questions.</p></main>
  }

  const progressPercent = Math.round(((currentIndex + 1) / questions.length) * 100)
  const isWritten = question.type === 'written'

  return <main className="exam-page">
    <header className="exam-page-header">
      <Link href={`/classroom/${encodeURIComponent(data.exam.courseSlug)}`} className="button button-outline"><ArrowLeft /> Back to classroom</Link>
      <span className="exam-page-status">{isSaving ? 'Saving answers…' : 'Answers autosaved'}</span>
    </header>
    <section className="exam-panel">
      <div className="exam-heading">
        <div><span className="eyebrow">MODULE EXAM</span><h1>{data.exam.title}</h1><p>{data.exam.description}</p></div>
        {data.exam.durationMin !== null && <div className={`exam-timer${remainingSeconds !== null && remainingSeconds <= 60 ? ' urgent' : ''}`} role="timer" aria-live="off"><Clock3 /><span>{timerReady && remainingSeconds !== null ? formatTime(remainingSeconds) : '...'}</span></div>}
      </div>
      <div className="exam-progress-copy"><span>Question {currentIndex + 1} of {questions.length}</span><b>{progressPercent}%</b></div>
      <div className="exam-progress-track" role="progressbar" aria-valuenow={progressPercent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${progressPercent}%` }} /></div>
      <nav className="exam-question-nav" aria-label="Exam questions">
        {questions.map((item, index) => {
          const answered = item.type === 'written'
            ? Boolean(answers[item.id]?.writtenText?.trim())
            : Boolean(answers[item.id]?.selectedOptionIds.length)
          return <button key={item.id} type="button" className={`${index === currentIndex ? 'active' : ''}${answered ? ' answered' : ''}`} aria-label={`Question ${index + 1}${answered ? ', answered' : ', unanswered'}`} aria-current={index === currentIndex ? 'step' : undefined} onClick={() => setCurrentIndex(index)}>{index + 1}</button>
        })}
      </nav>
      <article className="exam-question">
        <div className="exam-question-title"><span>QUESTION {currentIndex + 1}</span><b>{question.marks} mark{question.marks === 1 ? '' : 's'}</b></div>
        <h2>{question.text}</h2>
        {isWritten
          ? <label className="exam-written-answer">Your answer<textarea maxLength={5000} rows={8} value={currentAnswer.writtenText ?? ''} onChange={(event) => updateAnswer(question.id, (answer) => ({ ...answer, writtenText: event.target.value }))} /><small>{(currentAnswer.writtenText ?? '').length}/5000 characters</small></label>
          : <fieldset className="exam-answer-options">
            <legend>{question.type === 'single' ? 'Choose one answer.' : 'Choose all that apply.'}</legend>
            {question.options.map((option) => {
              const checked = currentAnswer.selectedOptionIds.includes(option.id)
              return <label className={`exam-answer-option${checked ? ' selected' : ''}`} key={option.id}>
                <input
                  type={question.type === 'single' ? 'radio' : 'checkbox'}
                  name={`answer-${question.id}`}
                  value={option.id}
                  checked={checked}
                  onChange={(event) => updateAnswer(question.id, (answer) => ({
                    ...answer,
                    selectedOptionIds: question.type === 'single'
                      ? [option.id]
                      : event.target.checked
                        ? [...new Set([...answer.selectedOptionIds, option.id])]
                        : answer.selectedOptionIds.filter((id) => id !== option.id),
                  }))}
                />
                <span>{option.text}</span>
              </label>
            })}
          </fieldset>}
      </article>
      {error && <p className="exam-error" role="alert">{error}</p>}
      <footer className="exam-controls">
        <button className="button button-outline" type="button" disabled={currentIndex === 0 || isSubmitting} onClick={() => setCurrentIndex((index) => Math.max(0, index - 1))}><ArrowLeft /> Previous</button>
        {currentIndex < questions.length - 1
          ? <button className="button button-primary" type="button" disabled={isSubmitting} onClick={() => setCurrentIndex((index) => Math.min(questions.length - 1, index + 1))}>Next <ArrowRight /></button>
          : <button className="button button-primary" type="button" disabled={isSubmitting} onClick={() => void submit(true)}>{isSubmitting ? 'Submitting…' : 'Submit exam'} <Check /></button>}
      </footer>
    </section>
  </main>
}

function ExamResult({ data }: { data: Extract<ExamAttemptPageData, { mode: 'result' }> }) {
  const passed = data.passed
  return <main className="exam-page">
    <header className="exam-page-header">
      <Link href={`/classroom/${encodeURIComponent(data.exam.courseSlug)}`} className="button button-outline"><ArrowLeft /> Back to classroom</Link>
      <span className={`exam-result-status ${data.attempt.status}`}>{data.attempt.status === 'graded' ? 'Graded' : 'Submitted for review'}</span>
    </header>
    <section className="exam-panel exam-result-panel">
      <div className="exam-heading"><div><span className="eyebrow">EXAM RESULT</span><h1>{data.exam.title}</h1><p>{data.attempt.status === 'graded' ? 'Your exam has been graded.' : 'Your multiple-choice answers are scored. Written answers are pending review.'}</p></div></div>
      <div className="exam-score-grid">
        <article><span>Multiple-choice score</span><b>{data.attempt.mcqScore ?? 0} / {data.mcqMaxScore}</b></article>
        {data.writtenQuestionCount > 0 && <article><span>Written answers</span><b>Pending review</b></article>}
        <article><span>Maximum marks</span><b>{data.attempt.maxScore}</b></article>
        {data.attempt.status === 'graded' && <article className={passed ? 'passed' : 'not-passed'}><span>Result</span><b>{passed ? 'Passed' : 'Not passed'}</b><small>Pass mark: {data.exam.passPercent}%</small></article>}
      </div>
      {data.revealAllowed && data.review && <section className="exam-review">
        <h2>Answer review</h2>
        {data.review.map((question, index) => (
          <article className="exam-review-question" key={question.id}>
            <div className="exam-question-title"><span>QUESTION {index + 1}</span><b>{question.marks} mark{question.marks === 1 ? '' : 's'}</b></div>
            <h3>{question.text}</h3>
            {question.type === 'written'
              ? <div className="exam-written-review"><b>Your response</b><p>{question.writtenText || 'No written response submitted.'}</p><small>Pending review</small></div>
              : <ul className="exam-review-options">{question.options.map((option) => (
                <li className={option.isCorrect ? 'correct' : option.selected ? 'incorrect' : ''} key={option.id}>
                  <span>{option.isCorrect ? <Check /> : option.selected ? <X /> : null}</span>
                  <span>{option.text}</span>
                  <b>{option.isCorrect ? option.selected ? 'Correct · Your choice' : 'Correct answer' : option.selected ? 'Incorrect choice' : ''}</b>
                </li>
              ))}</ul>}
            {question.explanation && <p className="exam-explanation"><b>Explanation</b>{question.explanation}</p>}
          </article>
        ))}
      </section>}
      {!data.revealAllowed && <p className="exam-reveal-note">Answer review is not available yet.</p>}
    </section>
  </main>
}
