'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import { ArrowLeft, ArrowRight, BadgeCheck, BookOpen, Check, ChevronDown, ChevronRight, CircleHelp, ClipboardCheck, Clock3, Download, FileText, LockKeyhole, LogOut, Play, Settings2, X } from 'lucide-react'
import { LogoutButton } from '@/components/auth/logout-button'
import type { Course, PublicExam, PublicModule } from './data'
import { LessonVideo } from './lesson-video'
import { Brand } from './site-header'
import { isFreeProvider } from '@/lib/video-providers'

const questions = [
  { prompt: 'Which is the most natural way to introduce yourself?', answers: ['I am called Alex Morgan.', 'Hi, I’m Alex. Nice to meet you!', 'The name for me is Alex.'], correct: 1 },
  { prompt: 'What’s a friendly way to ask someone to repeat?', answers: ['Say it again now.', 'Could you say that one more time?', 'Repeat the sentence.'], correct: 1 },
  { prompt: 'Choose the best response to “How’s your day going?”', answers: ['It goes by walking.', 'Pretty good, thanks! How about yours?', 'I day good.'], correct: 1 },
]

export function ClassroomPage({ course, modules, studentName, isLoggedIn, isAdmin, canTrackProgress }: {
  course: Course
  modules: PublicModule[]
  studentName: string
  isLoggedIn: boolean
  isAdmin: boolean
  canTrackProgress: boolean
}) {
  const router = useRouter()
  let startIndex = 0
  const groupedLessons = modules.map((module) => {
    const group = { ...module, startIndex }
    startIndex += module.lessons.length
    return group
  })
  const allLessons = groupedLessons.flatMap((group) => group.lessons)
  const [lessonIndex, setLessonIndex] = useState(0)
  const [completed, setCompleted] = useState<number[]>(() => allLessons.flatMap((lesson, index) => lesson.completed ? [index] : []))
  const [savingProgress, setSavingProgress] = useState(false)
  const [quizOpen, setQuizOpen] = useState(false)
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null)
  const [submitted, setSubmitted] = useState(false)
  const [showTranscript, setShowTranscript] = useState(false)
  const progress = allLessons.length ? Math.round((completed.length / allLessons.length) * 100) : 0
  const currentLesson = allLessons[lessonIndex]
  const currentModule = groupedLessons.find((group) => lessonIndex >= group.startIndex && lessonIndex < group.startIndex + group.lessons.length)
  const lessonTitle = currentLesson?.title ?? ''
  const learningObjectives = currentLesson?.learningObjectives
    ?.split(/\r?\n/)
    .map((objective) => objective.trim())
    .filter(Boolean) ?? []
  const lessonResources = [
    { kind: 'notes', label: 'Lesson notes', fileName: currentLesson?.notesPdfName },
    { kind: 'worksheet', label: 'Practice worksheet', fileName: currentLesson?.worksheetPdfName },
  ].filter((resource): resource is typeof resource & { fileName: string } => Boolean(resource.fileName))
  const resourceCount = lessonResources.length + Number(Boolean(currentLesson?.notes?.trim()))
  const markComplete = async () => {
    const lesson = allLessons[lessonIndex]
    if (!lesson || !canTrackProgress || completed.includes(lessonIndex) || savingProgress) return

    setSavingProgress(true)
    try {
      const response = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ lessonId: lesson.id }),
      })
      const result = await response.json()
      if (!response.ok) {
        toast.error(result.error ?? 'Could not save your lesson progress.')
        return
      }
      setCompleted((current) => current.includes(lessonIndex) ? current : [...current, lessonIndex])
      toast.success('Lesson marked complete. Nice work!')
    } catch {
      toast.error('Could not save your lesson progress. Please try again.')
    } finally {
      setSavingProgress(false)
    }
  }
  const goToLesson = (index: number) => {
    setLessonIndex(index)
    setQuizOpen(false)
    setSubmitted(false)
    setSelectedAnswer(null)
  }
  const nextLesson = () => { if (lessonIndex < allLessons.length - 1) { goToLesson(lessonIndex + 1); window.scrollTo({ top: 0, behavior: 'smooth' }) } else setQuizOpen(true) }

  return <main className="classroom-shell"><header className="classroom-header"><Link href="/dashboard/courses" className="classroom-back"><ArrowLeft /><span>My courses</span></Link><span className="classroom-divider" /><Brand /><div className="classroom-course-head"><b>{course.title}</b><span>{progress}% complete</span></div><div className="classroom-progress"><span style={{ width: `${progress}%` }} /></div><button className="classroom-help" aria-label="Get help" onClick={() => toast('Your instructor is here to help')}><CircleHelp /></button><LogoutButton className="classroom-help"><LogOut /></LogoutButton><button className="classroom-profile" aria-label={`Student profile for ${studentName}`}>{studentInitials(studentName)}</button></header>
    <div className="classroom-layout"><section className="classroom-main"><div className="classroom-eyebrow"><Link href={`/courses/${course.slug}`}>{course.category}</Link><ChevronRight /><span>{currentModule?.title ?? 'Course module'}</span><ChevronRight /><span>Lesson {lessonIndex + 1}</span></div><div className="classroom-player" style={{ backgroundImage: `linear-gradient(180deg, rgba(8,12,27,.05), rgba(8,12,27,.58)), url("${course.image}")` }}><div className="video-watermark"><span className="video-mark"><BookOpen /></span><b>LearnHub <small>CLASSROOM</small></b></div><LessonVideo lesson={currentLesson} courseSlug={course.slug} onEnded={markComplete} /></div>
      <div className="lesson-heading"><div><span className="eyebrow">LESSON {String(lessonIndex + 1).padStart(2, '0')} · {currentLesson?.durationMin ?? 12} MIN</span><h1>{lessonTitle}</h1><p>{currentLesson?.summary || 'Learn practical English with clear, real-life examples and guided practice.'}</p></div>{canTrackProgress ? <button className={completed.includes(lessonIndex) ? 'button button-complete' : 'button button-primary'} onClick={markComplete} disabled={savingProgress || completed.includes(lessonIndex)}>{completed.includes(lessonIndex) ? <Check /> : <BadgeCheck />}{savingProgress ? 'Saving…' : completed.includes(lessonIndex) ? 'Completed' : 'Mark complete'}</button> : isAdmin ? <span className="button button-outline">Admin preview</span> : <Link className="button button-outline" href={isLoggedIn ? `/courses/${course.slug}` : `/login?callbackUrl=${encodeURIComponent(`/classroom/${course.slug}`)}`}>{isLoggedIn ? 'Enrollment required' : 'Log in to track progress'}</Link>}</div>
      {showTranscript && <div className="transcript-panel"><div><b>Lesson notes</b><button aria-label="Close notes" onClick={() => setShowTranscript(false)}><X /></button></div><p>{currentLesson?.notes?.trim() || 'No lesson notes have been added.'}</p></div>}
      <div className="classroom-tabs"><button className="active">Lesson overview</button><button onClick={() => setShowTranscript(!showTranscript)}>Notes & resources <span>{resourceCount}</span></button><button onClick={() => toast('Discussion is ready')}>Discussion <span>4</span></button></div>
      {(currentLesson?.overview?.trim() || learningObjectives.length > 0 || lessonResources.length > 0) && <section className="lesson-description"><h2>In this lesson</h2>{currentLesson?.overview?.trim() && <p>{currentLesson.overview}</p>}{learningObjectives.length > 0 && <div className="lesson-objectives">{learningObjectives.map((objective) => <span key={objective}><Check /> {objective}</span>)}</div>}{lessonResources.length > 0 && <div className="resource-downloads">{lessonResources.map((resource) => <a key={resource.kind} href={`/api/lessons/${encodeURIComponent(currentLesson.id)}/resources/${resource.kind}`} download><FileText /><span><b>{resource.label}</b><small>{resource.fileName}</small></span><Download /></a>)}</div>}</section>}
      <div className="lesson-bottom-actions"><button className="button button-outline" disabled={lessonIndex === 0} onClick={() => goToLesson(Math.max(lessonIndex - 1, 0))}><ArrowLeft /> Previous lesson</button><button className="quiz-launch" onClick={() => { setQuizOpen(true); setSubmitted(false); setSelectedAnswer(null) }}><CircleHelp /> Quick knowledge check <ArrowRight /></button><button className="button button-primary" onClick={nextLesson}>Next lesson <ArrowRight /></button></div>
    </section>
    <aside className="classroom-sidebar"><div className="curriculum-header"><div><span className="eyebrow">YOUR LEARNING PATH</span><h2>Course curriculum</h2></div><button aria-label="Course options" onClick={() => toast('Course options')}><Settings2 /></button></div><div className="curriculum-course-info"><span className="curriculum-course-image" style={{ backgroundImage: `url("${course.image}")` }} /><div><b>{course.title}</b><small>{allLessons.length} lessons · {course.hours}h</small></div></div><div className="curriculum-progress-copy"><span>Your progress</span><b>{progress}%</b></div><div className="progress-line curriculum-progress-bar"><span style={{ width: `${progress}%` }} /></div>{groupedLessons.map((group, groupIndex) => { const startIndex = group.startIndex; const incompleteCount = group.lessons.filter((_, localIndex) => !completed.includes(startIndex + localIndex)).length; return <details className="curriculum-module" key={group.title} open={groupIndex === 0 || (lessonIndex >= startIndex && lessonIndex < startIndex + group.lessons.length)}><summary><span><b>{group.title}</b><small>{group.lessons.length} lessons</small></span><ChevronDown /></summary><div className="module-lessons">{group.lessons.map((lesson, localIndex) => { const index = startIndex + localIndex; const locked = !canTrackProgress && !isFreeProvider(lesson.provider) && !lesson.isPreview; return <button key={lesson.id} onClick={() => goToLesson(index)} className={lessonIndex === index ? 'current' : ''}><span className={completed.includes(index) ? 'lesson-status done' : 'lesson-status'}>{completed.includes(index) ? <Check /> : locked ? <LockKeyhole /> : <Play />}</span><span>{lesson.title}<small>{lesson.durationMin ? `${lesson.durationMin} min` : '12 min'}</small></span></button> })}</div>{canTrackProgress && group.resourcePdfName && <a className="module-resource-download" href={`/api/modules/${encodeURIComponent(group.id)}/resource`} download><FileText /><span><b>Module PDF</b><small>{group.resourcePdfName}</small></span><Download /></a>}{group.exam && <ModuleExamCard exam={group.exam} isAdmin={isAdmin} incompleteLessonCount={incompleteCount} onStart={async () => {
      try {
        const response = await fetch(`/api/exams/${encodeURIComponent(group.exam!.id)}/start`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({}),
        })
        const result: { error?: string; attemptId?: string; latestAttemptId?: string } = await response.json()
        if (!response.ok) {
          if (result.latestAttemptId) {
            router.push(`/exam-attempt/${encodeURIComponent(result.latestAttemptId)}`)
            return
          }
          throw new Error(result.error ?? 'Could not start this exam.')
        }
        if (!result.attemptId) throw new Error('The exam attempt could not be opened.')
        router.push(`/exam-attempt/${encodeURIComponent(result.attemptId)}`)
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not start this exam.')
      }
    }} />}</details> })}<div className="curriculum-quiz-card"><span className="quiz-card-icon"><CircleHelp /></span><div><b>Ready for a quick quiz?</b><small>Test what you’ve learned so far.</small></div><button aria-label="Start course quiz" onClick={() => setQuizOpen(true)}><ArrowRight /></button></div><Link href={`/courses/${course.slug}`} className="classroom-course-link">Course details <ArrowRight /></Link></aside></div>
    {quizOpen && <QuizModal onClose={() => setQuizOpen(false)} selected={selectedAnswer} setSelected={setSelectedAnswer} submitted={submitted} setSubmitted={setSubmitted} />}
  </main>
}

function ModuleExamCard({ exam, isAdmin, incompleteLessonCount, onStart }: {
  exam: PublicExam
  isAdmin: boolean
  incompleteLessonCount: number
  onStart: () => Promise<void>
}) {
  const [pending, setPending] = useState(false)
  const start = async () => {
    if (pending) return
    setPending(true)
    await onStart()
    setPending(false)
  }
  const active = Boolean(exam.activeAttemptId)
  const locked = !isAdmin && incompleteLessonCount > 0 && !active
  const exhausted = !active && exam.attemptsUsed >= exam.maxAttempts

  return <section className="module-exam-card">
    <div className="module-exam-copy">
      <span className="module-exam-icon"><ClipboardCheck /></span>
      <div><b>Module Exam</b><small>{exam.title} · {exam.questionCount} questions{exam.durationMin === null ? '' : ` · ${exam.durationMin} min`}</small></div>
    </div>
    {locked
      ? <p className="module-exam-locked"><LockKeyhole /> Complete the remaining {incompleteLessonCount} lesson{incompleteLessonCount === 1 ? '' : 's'} in this module to unlock the exam.</p>
      : <div className="module-exam-actions">
        {exhausted
          ? exam.latestAttemptId && <Link className="button button-outline" href={`/exam-attempt/${encodeURIComponent(exam.latestAttemptId)}`}>View result <ArrowRight /></Link>
          : <button className="button button-primary" type="button" disabled={pending} onClick={() => void start()}>{pending ? 'Opening…' : active ? 'Continue exam' : 'Start exam'} <ArrowRight /></button>}
        {!active && exam.latestAttemptId && !exhausted && <Link className="module-exam-result-link" href={`/exam-attempt/${encodeURIComponent(exam.latestAttemptId)}`}>View previous result</Link>}
        <small>{exam.attemptsUsed} of {exam.maxAttempts} attempts used</small>
      </div>}
  </section>
}

function studentInitials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'
}

function QuizModal({ onClose, selected, setSelected, submitted, setSubmitted }: { onClose: () => void; selected: number | null; setSelected: (answer: number) => void; submitted: boolean; setSubmitted: (value: boolean) => void }) {
  const question = questions[0]
  return <div className="quiz-overlay" role="presentation" onClick={(event) => { if (event.target === event.currentTarget) onClose() }}><section className="quiz-modal" role="dialog" aria-modal="true" aria-labelledby="quiz-title"><header><span><CircleHelp /> QUICK KNOWLEDGE CHECK</span><button aria-label="Close quiz" onClick={onClose}><X /></button></header><div className="quiz-progress"><span style={{ width: submitted ? '100%' : '33%' }} /></div>{submitted ? <div className="quiz-result"><span className={selected === question.correct ? 'quiz-result-icon correct' : 'quiz-result-icon'}>{selected === question.correct ? <Check /> : '!'}</span><span className="eyebrow">QUESTION 1 OF 3</span><h2>{selected === question.correct ? 'Lovely work.' : 'Good try. Keep practicing.'}</h2><p>{selected === question.correct ? 'That’s the most natural way to introduce yourself in a friendly conversation.' : `The best answer is: “${question.answers[question.correct]}”`}</p><button className="button button-primary button-large" onClick={onClose}>Back to lesson <ArrowRight /></button></div> : <div className="quiz-body"><span className="eyebrow">QUESTION 1 OF 3</span><h2 id="quiz-title">{question.prompt}</h2><div className="quiz-options">{question.answers.map((answer, index) => <button key={answer} onClick={() => setSelected(index)} className={selected === index ? 'selected' : ''}><span className="quiz-option-letter">{String.fromCharCode(65 + index)}</span>{answer}{selected === index && <Check />}</button>)}</div><div className="quiz-modal-footer"><span>Take your time. You&apos;ve got this.</span><button className="button button-primary" disabled={selected === null} onClick={() => setSubmitted(true)}>Check answer <ArrowRight /></button></div></div>}</section></div>
}
