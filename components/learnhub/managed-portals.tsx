'use client'

import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { ArrowRight, ArrowUpRight, BookOpen, Check, ChevronDown, Copy, FileText, GraduationCap, Images, LayoutDashboard, LogOut, Menu, Pencil, Plus, RotateCcw, Search, Settings2, ShieldCheck, Trash2, Users, WalletCards, X } from 'lucide-react'
import { LogoutButton } from '@/components/auth/logout-button'
import { AdminHomeHeroSettings } from '@/components/learnhub/admin-home-hero-settings'
import { AdminFooterSettings } from '@/components/learnhub/admin-footer-settings'
import { AdminGallerySettings } from '@/components/learnhub/admin-gallery-settings'
import { AdminCourseWorkspace, AdminCoursesList, type AdminCourseWorkspaceData } from '@/components/learnhub/admin-course-workspace'
import { AdminHlsVideoInfo } from '@/components/learnhub/admin-hls-video-info'
import { Brand } from './site-header'
import { adminRoutes, publicRoutes } from '@/lib/routes'
import { isFreeProvider, isHlsProvider, isVideoProvider, VIDEO_PROVIDERS, VIDEO_PROVIDER_LABELS, type VideoProvider } from '@/lib/video-providers'

type StudentCourse = {
  id: string
  slug: string
  title: string
  category: string
  level: string
  image: string
  instructor: string
  enrolledAt: string
  completedAt: string | null
  lessonCount: number
  completedLessonCount: number
  completionPercent: number
  durationMin: number
  lessons: { id: string; title: string; position: number; durationMin: number | null; completed: boolean }[]
}

type StudentUser = { id: string; name: string; email: string; bio: string; createdAt: string }

export type AdminStudent = {
  id: string; name: string; email: string; phone: string | null; bio: string | null; active: boolean; createdAt: string
  _count: { enrollments: number }
}
export type AdminCourse = {
  id: string; slug: string; title: string; category: string; level: string; description: string
  learningOutcomes: string | null; includedItems: string | null
  price: number; image: string; instructor: string; published: boolean; hours: number
  _count: { lessons: number; enrollments: number; payments: number }
}
export type AdminCategory = { id: string; name: string; createdAt: string }
export type AdminLesson = {
  id: string; courseId: string; moduleId: string; courseTitle: string; moduleTitle: string; title: string; position: number; durationMin: number | null
  summary: string | null; overview: string | null; learningObjectives: string | null; notes: string | null
  notesPdfName: string | null; worksheetPdfName: string | null
  coursePrice: number; provider: VideoProvider; isPreview: boolean; videoReady: boolean; videoReadiness: Record<VideoProvider, boolean>
}
export type AdminExam = {
  id: string
  title: string
  description: string
  durationMin: number | null
  passPercent: number
  maxAttempts: number
  revealAnswers: 'after_submit' | 'after_last_attempt' | 'never'
  shuffleQuestions: boolean
  published: boolean
  questions: {
    id: string
    type: 'single' | 'multi' | 'written'
    text: string
    marks: number
    explanation: string | null
    options: { id: string; text: string; isCorrect: boolean }[]
  }[]
}
export type AdminModule = {
  id: string; courseId: string; title: string; position: number; lessonCount: number
  resourcePdfName: string | null; exam: AdminExam | null
}
export type AdminEnrollment = {
  id: string; userId: string; courseId: string; createdAt: string; user: { id: string; name: string; email: string }
  course: { id: string; title: string; slug: string; price: number }
}
export type AdminPayment = {
  id: string; reference: string | null; senderPhone: string | null; amount: number; status: string; createdAt: string; verificationDueAt: string; overdue: boolean
  user: { name: string; email: string; phone: string | null }; course: { title: string; slug: string }
}

const studentLinks = [
  { href: '/dashboard', label: 'Overview', icon: LayoutDashboard },
  { href: '/dashboard/courses', label: 'My courses', icon: BookOpen },
  { href: '/dashboard/progress', label: 'My progress', icon: ArrowUpRight },
  { href: '/dashboard/certificates', label: 'My certificates', icon: ShieldCheck },
  { href: '/dashboard/profile', label: 'My profile', icon: Users },
]
const adminLinks = [
  { href: adminRoutes.overview(), label: 'Overview', icon: LayoutDashboard },
  { href: adminRoutes.students(), label: 'Students', icon: Users },
  { href: adminRoutes.courses(), label: 'Courses', icon: BookOpen },
  { href: adminRoutes.lessons(), label: 'Lessons & videos', icon: FileText },
  { href: adminRoutes.enrollments(), label: 'Enrollments', icon: GraduationCap },
  { href: adminRoutes.payments(), label: 'Payments', icon: WalletCards },
  { href: adminRoutes.gallery(), label: 'Gallery', icon: Images },
  { href: adminRoutes.footer(), label: 'Site settings', icon: Settings2 },
]

export function StudentPortal({ section, user, courses }: { section: string; user: StudentUser; courses: StudentCourse[] }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const titleMap: Record<string, string> = {
    overview: 'Your learning overview', courses: 'My courses', progress: 'My progress',
    certificates: 'My certificates', profile: 'Your profile',
  }
  const title = titleMap[section] ?? 'Your learning space'
  const completedLessons = courses.reduce((sum, course) => sum + course.completedLessonCount, 0)
  const completedCourses = courses.filter((course) => course.lessonCount > 0 && course.completionPercent === 100)
  const totalLessons = courses.reduce((sum, course) => sum + course.lessonCount, 0)
  const totalMinutes = courses.reduce((sum, course) => sum + course.lessons.filter((lesson) => lesson.completed).reduce((mins, lesson) => mins + (lesson.durationMin ?? 0), 0), 0)
  const latestCourse = courses.find((course) => course.completionPercent < 100)

  return (
    <main className="portal-shell">
      <aside className={`portal-sidebar learner-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand"><Brand light /><button className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>×</button></div>
        <div className="sidebar-user"><span className="user-avatar">{initials(user.name)}</span><span><b>{user.name}</b><small>{user.email}</small></span><ChevronDown /></div>
        <div className="sidebar-label">LEARNING SPACE</div>
        <nav className="portal-nav" aria-label="Student navigation">{studentLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setSidebarOpen(false)} className={(section === 'overview' ? href === '/dashboard' : href === `/dashboard/${section}`) ? 'active' : ''}><Icon /><span>{label}</span>{label === 'My courses' && <i>{courses.length}</i>}</Link>)}</nav>
        <div className="sidebar-help"><span><GraduationCap /></span><b>Need a hand?</b><p>Our learning team is here for you.</p><Link href="/contact">Get support <ArrowRight /></Link></div>
        <LogoutButton className="sidebar-logout"><LogOut /> Log out</LogoutButton>
      </aside>
      <section className="portal-main">
        <header className="portal-topbar"><button className="portal-menu-button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu /></button><div className="portal-breadcrumb"><span>LearnHub</span><span>/</span><b>{title}</b></div><div className="portal-top-actions"><LogoutButton className="icon-button portal-icon"><LogOut /></LogoutButton><span className="user-avatar small-avatar">{initials(user.name)}</span></div></header>
        <div className="portal-content">
          <div className="portal-page-heading"><div><span className="eyebrow">{section === 'profile' ? 'YOUR ACCOUNT' : `LEARNING SINCE ${formatDate(user.createdAt).toUpperCase()}`}</span><h1>{section === 'overview' ? `Welcome back, ${user.name}.` : title}{section === 'overview' && <span className="heading-sparkle">✳</span>}</h1><p>{section === 'overview' ? 'Your learning activity and courses, all in one place.' : 'Your learning journey, all in one place.'}</p></div></div>
          {section === 'overview' && <StudentOverview courses={courses} latestCourse={latestCourse} completedCourses={completedCourses.length} completedLessons={completedLessons} totalMinutes={totalMinutes} />}
          {section === 'courses' && <StudentCourses courses={courses} />}
          {section === 'progress' && <StudentProgress courses={courses} totalLessons={totalLessons} completedLessons={completedLessons} totalMinutes={totalMinutes} />}
          {section === 'certificates' && <StudentCertificates courses={completedCourses} />}
          {section === 'profile' && <StudentProfile user={user} />}
          {!['overview', 'courses', 'progress', 'certificates', 'profile'].includes(section) && <section className="portal-card section-panel"><span className="eyebrow">YOUR ACCOUNT</span><h2>{title}</h2><p className="panel-lede">This area is not available yet.</p></section>}
        </div>
      </section>
    </main>
  )
}

function StudentOverview({ courses, latestCourse, completedCourses, completedLessons, totalMinutes }: {
  courses: StudentCourse[]; latestCourse?: StudentCourse; completedCourses: number; completedLessons: number; totalMinutes: number
}) {
  const stats = [
    { label: 'Courses enrolled', value: courses.length, icon: BookOpen, tone: 'lavender' },
    { label: 'Courses completed', value: completedCourses, icon: Check, tone: 'mint' },
    { label: 'Lessons finished', value: completedLessons, icon: Check, tone: 'peach' },
    { label: 'Learning hours', value: `${(totalMinutes / 60).toFixed(1)}h`, icon: ArrowUpRight, tone: 'blue' },
  ]
  return <>
    <div className="student-stats-grid">{stats.map(({ label, value, icon: Icon, tone }) => <article className="student-stat-card" key={label}><span className={`stat-icon ${tone}`}><Icon /></span><small>{label}</small><b>{value}</b><span className="stat-detail">From your recorded learning</span></article>)}</div>
    <section className="portal-card continue-card"><div className="portal-card-heading"><div><span className="eyebrow">PICK UP WHERE YOU LEFT OFF</span><h2>{latestCourse ? 'Continue learning' : 'Your learning library'}</h2></div><Link href="/dashboard/courses" className="text-action">All courses <ArrowRight /></Link></div>
      {latestCourse ? <div className="continue-course"><span className="continue-image" style={{ backgroundImage: `url("${latestCourse.image}")` }} role="img" aria-label={latestCourse.title} /><div className="continue-info"><span className="course-meta-top">{latestCourse.category}</span><h3>{latestCourse.title}</h3><p>{latestCourse.completedLessonCount} of {latestCourse.lessonCount} lessons completed</p><div className="progress-line"><span style={{ width: `${latestCourse.completionPercent}%` }} /></div><span className="progress-copy">{latestCourse.completionPercent}% complete</span></div><Link href={publicRoutes.classroom(latestCourse.slug)} className="button button-primary continue-button">Continue <ArrowRight /></Link></div> : <p className="panel-lede">You are not enrolled in any courses yet. Explore the catalog to get started.</p>}
    </section>
    <section className="portal-card upcoming-card"><div className="portal-card-heading"><div><span className="eyebrow">YOUR COURSES</span><h2>Learning progress</h2></div></div>{courses.length ? <div className="recommended-row">{courses.slice(0, 3).map((course) => <Link className="recommended-card" key={course.id} href={publicRoutes.classroom(course.slug)}><span className="recommended-thumb" style={{ backgroundImage: `url("${course.image}")` }} /><span><small>{course.category}</small><b>{course.title}</b><i>{course.completionPercent}% complete</i></span><ArrowUpRight /></Link>)}</div> : <p className="panel-lede">Enrolled courses will appear here.</p>}</section>
  </>
}

function StudentCourses({ courses }: { courses: StudentCourse[] }) {
  const [showCompleted, setShowCompleted] = useState(false)
  const rows = courses.filter((course) => (course.completionPercent === 100) === showCompleted)
  return <section className="portal-card section-panel"><div className="portal-card-heading"><div><span className="eyebrow">YOUR LEARNING LIBRARY</span><h2>Courses you&apos;re enrolled in</h2></div><Link href={publicRoutes.courses()} className="button button-primary"><Plus /> Find a course</Link></div><div className="filter-chips"><button className={!showCompleted ? 'active' : ''} onClick={() => setShowCompleted(false)}>In progress</button><button className={showCompleted ? 'active' : ''} onClick={() => setShowCompleted(true)}>Completed</button></div>{rows.map((course) => <div className="my-course-row" key={course.id}><span className="my-course-cover" style={{ backgroundImage: `url("${course.image}")` }} /><div className="my-course-details"><span>{course.category} · {course.level}</span><b>{course.title}</b><small>{course.completedLessonCount} / {course.lessonCount} lessons · Enrolled {formatDate(course.enrolledAt)}</small><div className="progress-line"><span style={{ width: `${course.completionPercent}%` }} /></div></div><Link className="button button-outline" href={publicRoutes.classroom(course.slug)}>{showCompleted ? 'Review' : 'Continue'} <ArrowRight /></Link></div>)}{!rows.length && <p className="panel-lede">{showCompleted ? 'You have not completed a course yet.' : 'You are not enrolled in any courses yet.'}</p>}</section>
}

function StudentProgress({ courses, totalLessons, completedLessons, totalMinutes }: {
  courses: StudentCourse[]; totalLessons: number; completedLessons: number; totalMinutes: number
}) {
  return <div className="student-main-grid"><section className="portal-card section-panel"><span className="eyebrow">YOUR GROWTH</span><h2>Progress that adds up.</h2><p className="panel-lede">You have completed {completedLessons} of {totalLessons} lessons across your enrolled courses and recorded {(totalMinutes / 60).toFixed(1)} learning hours.</p>{courses.map((course) => <div className="my-course-row" key={course.id}><div className="my-course-details"><b>{course.title}</b><small>{course.completedLessonCount} of {course.lessonCount} lessons</small><div className="progress-line"><span style={{ width: `${course.completionPercent}%` }} /></div></div><b>{course.completionPercent}%</b></div>)}</section><section className="portal-card section-panel"><span className="eyebrow">YOUR MILESTONES</span><h2>Little wins, often.</h2><div className="goal-card"><span className="goal-ring">{completedCoursesCount(courses)}<span> done</span></span><div><b>Courses completed</b><small>Course certificates appear when all lessons are complete.</small></div></div></section></div>
}

function StudentCertificates({ courses }: { courses: StudentCourse[] }) {
  return <section className="portal-card certificate-feature"><div className="certificate-decoration"><GraduationCap /></div><div><span className="eyebrow">A MILESTONE WORTH CELEBRATING</span>{courses.length ? <><h2>Your certificates.</h2>  {courses.map((course) => <p key={course.id}>Completed <b>{course.title}</b> on {formatDate(course.completedAt ?? course.enrolledAt)}.</p>)}</> : <><h2>Your certificates will appear here.</h2><p>Complete every lesson in an enrolled course to earn your first certificate.</p></>}</div><span className="certificate-ribbon"><Check /></span></section>
}

function StudentProfile({ user }: { user: StudentUser }) {
  const router = useRouter()
  const { update } = useSession()
  const [name, setName] = useState(user.name)
  const [bio, setBio] = useState(user.bio)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setPending(true)
    setError('')
    try {
      const response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, bio }),
      })
      const result = await response.json()
      if (!response.ok) {
        const message = result.error ?? 'Could not save your profile.'
        setError(message)
        toast.error(message)
        return
      }
      await update({ name })
      toast.success('Your profile has been saved.')
      router.refresh()
    } catch {
      const message = 'Could not save your profile. Please try again.'
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }
  return <form className="portal-card section-panel profile-panel" onSubmit={save}><span className="profile-avatar-large">{initials(user.name)}</span><div className="profile-intro"><span className="eyebrow">YOUR PUBLIC LEARNER PROFILE</span><h2>{user.name}</h2><p>Member since {formatDate(user.createdAt)}</p></div><label>Full name<input required minLength={1} maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label><label>Email address<input value={user.email} type="email" readOnly disabled /></label><label>About me<textarea maxLength={1000} value={bio} onChange={(event) => setBio(event.target.value)} rows={4} /></label>{error && <p role="alert">{error}</p>}<button className="button button-primary" type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save changes'} <Check /></button></form>
}

function completedCoursesCount(courses: StudentCourse[]) {
  return courses.filter((course) => course.lessonCount > 0 && course.completionPercent === 100).length
}

export type AdminData = {
  students: AdminStudent[]
  courses: AdminCourse[]
  modules: AdminModule[]
  categories: AdminCategory[]
  lessons: AdminLesson[]
  enrollments: AdminEnrollment[]
  payments: AdminPayment[]
}

export function AdminPortal({ section, adminName, data, courseWorkspace }: {
  section: string
  adminName: string
  data: AdminData
  courseWorkspace?: AdminCourseWorkspaceData
}) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const titles: Record<string, string> = { overview: 'Dashboard overview', students: 'Students', courses: 'Courses', categories: 'Categories', lessons: 'Lessons & videos', enrollments: 'Enrollments', payments: 'Payments', gallery: 'Gallery', footer: 'Site settings' }
  const title = section === 'course-editor'
    ? courseWorkspace?.course?.title ?? 'New course'
    : titles[section] ?? 'Dashboard overview'
  const activeSection = section === 'course-editor' ? 'courses' : titles[section] ? section : 'overview'
  const counts = [
    { label: 'Students', value: data.students.length, icon: Users, tone: 'lavender' },
    { label: 'Published courses', value: data.courses.filter((course) => course.published).length, icon: BookOpen, tone: 'mint' },
    { label: 'Enrollments', value: data.enrollments.length, icon: GraduationCap, tone: 'blue' },
    { label: 'Payments recorded', value: data.payments.length, icon: WalletCards, tone: 'peach' },
  ]
  return <main className="portal-shell admin-shell"><aside className={`portal-sidebar admin-sidebar ${sidebarOpen ? 'sidebar-open' : ''}`}><div className="sidebar-brand"><Brand light href={adminRoutes.overview()} ariaLabel="LearnHub Admin dashboard" /><button className="sidebar-close" aria-label="Close navigation" onClick={() => setSidebarOpen(false)}>×</button></div><div className="admin-account"><span className="admin-account-icon"><GraduationCap /></span><span><b>LearnHub</b><small>{adminName}</small></span><ChevronDown /></div><div className="sidebar-label">WORKSPACE</div><nav className="portal-nav" aria-label="Admin navigation">{adminLinks.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setSidebarOpen(false)} className={(activeSection === 'overview' ? href === adminRoutes.overview() : href === adminRoutes.section(activeSection)) ? 'active' : ''}><Icon /><span>{label}</span></Link>)}</nav><div className="admin-sidebar-foot"><span>LearnHub Admin</span><small>Management workspace</small></div><LogoutButton audience="admin" className="sidebar-logout"><LogOut /> Log out</LogoutButton></aside><section className="portal-main admin-main"><header className="portal-topbar"><button className="portal-menu-button" aria-label="Open navigation" onClick={() => setSidebarOpen(true)}><Menu /></button><div className="portal-breadcrumb"><span>LearnHub Admin</span><span>/</span><b>{title}</b></div><div className="portal-top-actions"><LogoutButton audience="admin" className="icon-button portal-icon"><LogOut /></LogoutButton><span className="admin-avatar">{initials(adminName)}</span></div></header><div className="portal-content admin-content"><div className="portal-page-heading"><div><span className="eyebrow">YOUR PLATFORM AT A GLANCE</span><h1>{title}</h1><p>Manage LearnHub data and accounts.</p></div></div>{activeSection === 'overview' ? <div className="admin-stats-grid">{counts.map(({ label, value, icon: Icon, tone }) => <article className="admin-stat-card" key={label}><div><span className={`stat-icon ${tone}`}><Icon /></span></div><small>{label}</small><b>{value}</b></article>)}</div> : section === 'course-editor' && courseWorkspace ? <AdminCourseWorkspace workspace={courseWorkspace} /> : activeSection === 'courses' ? <AdminCoursesList courses={data.courses} /> : activeSection === 'lessons' ? <AdminResource section="lessons" data={data} /> : activeSection === 'gallery' ? <AdminGallerySettings /> : activeSection === 'footer' ? <><AdminHomeHeroSettings /><AdminFooterSettings /></> : <AdminResource section={activeSection} data={data} />}</div></section></main>
}

type AdminRecord = { id: string; [key: string]: string | number | boolean | null }

function AdminResource({ section, data }: { section: string; data: AdminData }) {
  const router = useRouter()
  const [query, setQuery] = useState('')
  const [pendingId, setPendingId] = useState('')
  const [editingId, setEditingId] = useState('')
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)

  const { rows, columns } = getAdminRows(section, data)
  const filtered = rows.filter((row) => Object.values(row).join(' ').toLowerCase().includes(query.toLowerCase()))

  const copyLessonId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id)
      toast.success('Lesson ID copied.')
    } catch {
      toast.error('Could not copy the lesson ID.')
    }
  }

  const mutate = async (method: 'POST' | 'PATCH' | 'DELETE', body: Record<string, unknown>, successMessage?: string) => {
    setPending(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/${section}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const result = await response.json()
      if (!response.ok) {
        const message = result.error ?? 'The request could not be completed.'
        setError(message)
        toast.error(message)
        return false
      }
      router.refresh()
      if (section === 'payments' && typeof body.status === 'string') {
        const paymentMessages: Record<string, string> = {
          completed: 'Payment approved and course access granted.',
          failed: 'Payment rejected.',
          refunded: 'Payment refunded and course access revoked.',
        }
        toast.success(successMessage ?? paymentMessages[body.status] ?? 'Payment status updated.')
      } else if (section === 'students' && typeof body.active === 'boolean') {
        toast.success(body.active ? 'Student account activated.' : 'Student account suspended.')
      } else if (section === 'courses' && typeof body.published === 'boolean') {
        toast.success(body.published ? 'Course published.' : 'Course unpublished.')
      } else {
        const singular: Record<string, string> = {
          students: 'Student',
          courses: 'Course',
          categories: 'Category',
          lessons: 'Lesson',
          enrollments: 'Enrollment',
          payments: 'Payment',
        }
        const action = method === 'POST' ? 'created' : method === 'PATCH' ? 'updated' : 'deleted'
        toast.success(`${singular[section] ?? titleCase(section)} ${action}.`)
      }
      return true
    } catch {
      const message = 'The request could not be completed. Please try again.'
      setError(message)
      toast.error(message)
      return false
    } finally {
      setPending(false)
    }
  }

  const submitCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const body = adminFormBody(new FormData(form))
    if (await mutate('POST', body)) form.reset()
  }

  const submitEdit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const body = adminFormBody(new FormData(event.currentTarget))
    body.id = editingId
    if (await mutate('PATCH', body)) setEditingId('')
  }

  const actOnRow = async (row: AdminRecord) => {
    setPendingId(row.id)
    if (section === 'students') {
      await mutate('PATCH', { id: row.id, active: !row.active })
      setPendingId('')
      return
    }
    if (section === 'courses') {
      await mutate('PATCH', { id: row.id, published: !row.published })
      setPendingId('')
      return
    }
    await mutate('DELETE', { id: row.id })
    setPendingId('')
  }

  const deleteCourse = async (row: AdminRecord) => {
    const title = String(row.title ?? 'this course')
    if (!window.confirm(`Permanently delete "${title}" and all its modules and lessons? Courses with enrollments or payment records cannot be deleted.`)) return
    setPendingId(row.id)
    await mutate('DELETE', { id: row.id })
    setPendingId('')
  }

  const restorePayment = async (row: AdminRecord) => {
    const reference = String(row.reference ?? 'this payment')
    const confirmed = window.confirm(
      `Restore "${reference}" to Completed and grant course access? This only changes LearnHub; it does not reverse an external refund. Lesson progress deleted during refund cannot be recovered.`,
    )
    if (!confirmed) return
    setPendingId(row.id)
    await mutate('PATCH', { id: row.id, status: 'completed' }, 'Payment marked completed and course access restored.')
    setPendingId('')
  }

  return <>
    <section className="portal-card section-panel"><div className="portal-card-heading"><div><span className="eyebrow">ADMINISTRATION</span><h2>{section === 'payments' ? 'Review payment requests' : `Create ${section === 'lessons' ? 'a lesson' : section === 'enrollments' ? 'an enrollment' : `a ${section.slice(0, -1)}`}`}</h2></div></div><AdminCreateForm section={section} data={data} onSubmit={submitCreate} pending={pending} error={error} onClearError={() => setError('')} /></section>
    <div className="admin-table-tools"><label className="search-field"><Search /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${section}...`} aria-label={`Search ${section}`} /></label></div>
    {editingId && <section className="portal-card section-panel"><div className="portal-card-heading"><div><span className="eyebrow">EDIT RECORD</span><h2>Update {section === 'lessons' ? 'lesson and video' : section.slice(0, -1)}</h2></div></div><AdminEditForm section={section} id={editingId} data={data} onSubmit={submitEdit} pending={pending} error={error} onClearError={() => setError('')} onCancel={() => setEditingId('')} /></section>}
    <section className="portal-card data-table-card"><div className="table-heading"><div><b>{titleCase(section)}</b><span>{rows.length} records</span></div></div><div className="table-scroll"><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}<th>Actions</th></tr></thead><tbody>{filtered.map((row) => <tr key={row.id}>{columns.map((column) => {
      if (section === 'lessons' && column === 'Lesson ID') {
        return <td key={column}><code>{row.id}</code><button className="more-button" type="button" aria-label="Copy lesson ID" title="Copy lesson ID" onClick={() => void copyLessonId(row.id)}><Copy /></button></td>
      }
      if (section === 'lessons' && column === 'Video status') {
        return <td key={column}>{isVideoProvider(row.provider) && isHlsProvider(row.provider)
          ? <AdminHlsVideoInfo lessonId={row.id} videoReady={Boolean(row.videoReady)} />
          : <span className="status-pill">{row.videoReady ? 'Video ready' : 'No video yet'}</span>}</td>
      }
      if (section === 'lessons' && column === 'Provider') {
        const provider = row.provider
        return <td key={column}>{isVideoProvider(provider) ? VIDEO_PROVIDER_LABELS[provider] : ''}</td>
      }
      if (section === 'payments' && column === 'Status') {
        return <td key={column}>{row.status === 'pending' && row.overdue ? 'Overdue · pending' : formatAdminValue(row.status)}</td>
      }
      if (section === 'payments' && column === 'Verify by') {
        return <td key={column}>{String(row.verificationDueAt).slice(0, 16).replace('T', ' ')} UTC</td>
      }
      return <td key={column}>{formatAdminValue(row[columnKey(column)] ?? '')}</td>
    })}<td className="table-actions">
      {section === 'payments' ? row.status === 'pending' ? <><button className="more-button" type="button" disabled={pending} aria-label={`Approve payment ${row.reference}`} title="Approve payment and grant course access" onClick={() => void mutate('PATCH', { id: row.id, status: 'completed' })}><Check /></button><button className="more-button" type="button" disabled={pending} aria-label={`Reject payment ${row.reference}`} title="Reject payment" onClick={() => void mutate('PATCH', { id: row.id, status: 'failed' })}><X /></button></> : row.status === 'completed' ? <button className="more-button" type="button" disabled={pending} aria-label={`Refund payment ${row.reference}`} title="Refund and revoke course access" onClick={() => void mutate('PATCH', { id: row.id, status: 'refunded' })}><ShieldCheck /></button> : row.status === 'refunded' ? <button className="more-button" type="button" disabled={pending} aria-label={`Restore payment ${row.reference}`} title="Mark completed again and restore course access" onClick={() => void restorePayment(row)}><RotateCcw /></button> : null : <>
        {['students', 'categories', 'courses', 'lessons'].includes(section) && <button className="more-button" disabled={pending} aria-label={`Edit ${String(row[columns[0] ? columnKey(columns[0]) : 'id'])}`} onClick={() => setEditingId(row.id)}><Pencil /></button>}
        <button className="more-button" disabled={pending && pendingId === row.id} aria-label={`${['students', 'courses'].includes(section) ? 'Manage' : 'Delete'} ${String(row[columns[0] ? columnKey(columns[0]) : 'id'])}`} title={section === 'courses' ? row.published ? 'Unpublish course' : 'Publish course' : undefined} onClick={() => void actOnRow(row)}>{['students', 'courses'].includes(section) ? <ShieldCheck /> : <Trash2 />}</button>
        {section === 'courses' && <button className="more-button danger-action" type="button" disabled={pending} aria-label={`Delete course ${String(row.title)}`} title="Delete course" onClick={() => void deleteCourse(row)}><Trash2 /></button>}
      </>}</td></tr>)}</tbody></table>{!filtered.length && <div className="table-empty">No matching records.</div>}</div><div className="table-footer"><span>Showing {filtered.length} of {rows.length} records</span></div></section>
  </>
}

function adminFormBody(formData: FormData) {
  const body: Record<string, unknown> = Object.fromEntries(formData.entries())
  for (const key of ['price', 'position', 'durationMin', 'amount']) {
    if (typeof body[key] === 'string') {
      if (body[key] === '' && key === 'durationMin') body[key] = null
      else if (body[key] !== '') body[key] = Number(body[key])
    }
  }
  for (const key of ['published', 'isPreview']) {
    if (typeof body[key] === 'string') body[key] = body[key] === 'true'
  }
  if ('updateYoutubeId' in body) {
    const shouldUpdateYoutubeId = body.updateYoutubeId === 'true'
    delete body.updateYoutubeId
    if (!shouldUpdateYoutubeId) delete body.youtubeId
    else if (body.youtubeId === '') body.youtubeId = null
  } else if (body.youtubeId === '') {
    body.youtubeId = null
  }
  if ('updateBunnyVideoId' in body) {
    const shouldUpdateBunnyVideoId = body.updateBunnyVideoId === 'true'
    delete body.updateBunnyVideoId
    if (!shouldUpdateBunnyVideoId) delete body.bunnyVideoId
    else if (body.bunnyVideoId === '') body.bunnyVideoId = null
  } else if (body.bunnyVideoId === '') {
    body.bunnyVideoId = null
  }
  return body
}

function AdminEditForm({ section, id, data, onSubmit, pending, error, onClearError, onCancel }: {
  section: string; id: string; data: AdminData; onSubmit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean; error: string; onClearError: () => void; onCancel: () => void
}) {
  if (section === 'students') {
    const student = data.students.find((item) => item.id === id)
    if (!student) return null
    return <form className="admin-inline-form" onSubmit={onSubmit}><label>Full name<input required name="name" maxLength={100} defaultValue={student.name} /></label><button className="button button-primary" disabled={pending}>Save student</button><button type="button" className="button button-outline" onClick={onCancel}>Cancel</button></form>
  }
  if (section === 'categories') {
    const category = data.categories.find((item) => item.id === id)
    if (!category) return null
    return <form className="admin-inline-form" onSubmit={onSubmit}><label>Category name<input required name="name" maxLength={80} defaultValue={category.name} /></label><button className="button button-primary" disabled={pending}>Save category</button><button type="button" className="button button-outline" onClick={onCancel}>Cancel</button></form>
  }
  if (section === 'courses') {
    const course = data.courses.find((item) => item.id === id)
    if (!course) return null
    return <form className="admin-inline-form course-editor-form" onSubmit={onSubmit}><label>Title<input required name="title" maxLength={160} defaultValue={course.title} /></label><label>Slug<input required name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" defaultValue={course.slug} /></label><label>Category<select name="category" defaultValue={course.category}>{data.categories.map((category) => <option key={category.id}>{category.name}</option>)}</select></label><label>Level<input required name="level" maxLength={80} defaultValue={course.level} /></label><label>Instructor<input required name="instructor" maxLength={120} defaultValue={course.instructor} /></label><label>Price (BDT)<input required type="number" name="price" min="0" step="1" defaultValue={course.price} /></label><label>Published<select name="published" defaultValue={String(course.published)}><option value="false">Draft</option><option value="true">Published</option></select></label><label className="span-all">Description<textarea required name="description" rows={3} defaultValue={course.description} /></label><button className="button button-primary" disabled={pending}>Save course</button><button type="button" className="button button-outline" onClick={onCancel}>Cancel</button></form>
  }
  if (section === 'lessons') {
    const lesson = data.lessons.find((item) => item.id === id)
    if (!lesson) return null
    return <AdminLessonEditForm lesson={lesson} data={data} onSubmit={onSubmit} pending={pending} error={error} onClearError={onClearError} onCancel={onCancel} />
  }
  return null
}

function AdminLessonCreateForm({ data, onSubmit, pending, error, onClearError }: {
  data: AdminData
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean
  error: string
  onClearError: () => void
}) {
  const initialCourse = data.courses[0]
  const [courseId, setCourseId] = useState(initialCourse?.id ?? '')
  const [provider, setProvider] = useState<VideoProvider>(initialCourse && initialCourse.price > 0 ? 'r2' : 'youtube')
  const [isPreview, setIsPreview] = useState(false)
  const [moduleId, setModuleId] = useState(data.modules.find((module) => module.courseId === initialCourse?.id)?.id ?? '')
  const selectedCourse = data.courses.find((course) => course.id === courseId)
  const courseModules = data.modules.filter((module) => module.courseId === courseId)
  const accessError = selectedCourse && selectedCourse.price > 0 && isFreeProvider(provider) && !isPreview
    ? 'YouTube lessons in paid courses must be marked as a free preview.'
    : ''

  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (accessError) {
      event.preventDefault()
      return
    }
    onSubmit(event)
  }

  return <form className="admin-inline-form course-editor-form" onSubmit={submit}>
    <label>Course<select name="courseId" required value={courseId} onChange={(event) => {
      const nextCourseId = event.target.value
      const nextCourse = data.courses.find((course) => course.id === nextCourseId)
      setCourseId(nextCourseId)
      setModuleId(data.modules.find((module) => module.courseId === nextCourseId)?.id ?? '')
      setProvider(nextCourse && nextCourse.price > 0 ? 'r2' : 'youtube')
      onClearError()
    }}>{data.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label>
    <label>Module<select name="moduleId" required value={moduleId} onChange={(event) => setModuleId(event.target.value)}>{courseModules.map((module) => <option key={module.id} value={module.id}>{module.title}</option>)}</select></label>
    <label>Title<input required name="title" /></label>
    <label>Position<input required type="number" min="1" name="position" /></label>
    <label>Duration (minutes)<input type="number" min="0" name="durationMin" /></label>
    <label>Provider<select name="provider" value={provider} onChange={(event) => { if (isVideoProvider(event.target.value)) setProvider(event.target.value); onClearError() }}>{VIDEO_PROVIDERS.map((item) => <option key={item} value={item}>{VIDEO_PROVIDER_LABELS[item]}</option>)}</select></label>
    <label>Free preview<select name="isPreview" value={String(isPreview)} onChange={(event) => { setIsPreview(event.target.value === 'true'); onClearError() }}><option value="false">No</option><option value="true">Yes</option></select></label>
    {isFreeProvider(provider) && <label>YouTube ID<input name="youtubeId" /></label>}
    {!isFreeProvider(provider) && !isHlsProvider(provider) && <label>Bunny Video ID<input name="bunnyVideoId" placeholder="Bunny Stream video UUID" /><small className="field-hint">Copy the video ID from Bunny Stream.</small></label>}
    {isHlsProvider(provider) && <p className="field-hint span-all">The lesson ID and upload instructions will appear after the lesson is created.</p>}
    {(error || accessError) && <p className="form-error span-all" role="alert">{error || accessError}</p>}
    <button className="button button-primary" disabled={pending || !data.courses.length || !courseModules.length}><Plus /> Add lesson</button>
  </form>
}

function AdminLessonEditForm({ lesson, data, onSubmit, pending, error, onClearError, onCancel }: {
  lesson: AdminLesson
  data: AdminData
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  pending: boolean
  error: string
  onClearError: () => void
  onCancel: () => void
}) {
  const [provider, setProvider] = useState(lesson.provider)
  const [isPreview, setIsPreview] = useState(lesson.isPreview)
  const [bunnyVideoId, setBunnyVideoId] = useState('')
  const [replaceBunnyVideoId, setReplaceBunnyVideoId] = useState(false)
  const accessError = lesson.coursePrice > 0 && isFreeProvider(provider) && !isPreview
    ? 'YouTube lessons in paid courses must be marked as a free preview.'
    : ''
  const submit = (event: FormEvent<HTMLFormElement>) => {
    if (accessError) {
      event.preventDefault()
      return
    }
    onSubmit(event)
  }

  return <form className="admin-inline-form course-editor-form" onSubmit={submit}>
    <p className="panel-lede span-all">Course: {lesson.courseTitle}</p>
    <label>Title<input required name="title" defaultValue={lesson.title} /></label>
    <label>Position<input required type="number" min="1" max={data.lessons.filter((item) => item.courseId === lesson.courseId).length} name="position" defaultValue={lesson.position} /></label>
    <label>Duration (minutes)<input type="number" min="0" name="durationMin" defaultValue={lesson.durationMin ?? ''} /></label>
    <label>Provider<select name="provider" value={provider} onChange={(event) => { if (isVideoProvider(event.target.value)) setProvider(event.target.value); onClearError() }}>{VIDEO_PROVIDERS.map((item) => <option key={item} value={item}>{VIDEO_PROVIDER_LABELS[item]}</option>)}</select></label>
    <label>Free preview<select name="isPreview" value={String(isPreview)} onChange={(event) => { setIsPreview(event.target.value === 'true'); onClearError() }}><option value="false">No</option><option value="true">Yes</option></select></label>
    {isFreeProvider(provider) && <>
      <label>YouTube ID<input name="youtubeId" placeholder="Enter a new ID only if replacing it" /></label>
      <label><input type="hidden" name="updateYoutubeId" value="false" /><input type="checkbox" name="updateYoutubeId" value="true" /> Replace or clear current YouTube ID</label>
    </>}
    {!isFreeProvider(provider) && !isHlsProvider(provider) && <>
      <label>Bunny Video ID<input name="bunnyVideoId" value={bunnyVideoId} placeholder="Enter a new ID only if replacing it" onChange={(event) => { setBunnyVideoId(event.target.value); setReplaceBunnyVideoId(true) }} /><small className="field-hint">Copy the video ID from Bunny Stream.</small></label>
      <label><input type="hidden" name="updateBunnyVideoId" value="false" /><input type="checkbox" name="updateBunnyVideoId" value="true" checked={replaceBunnyVideoId} onChange={(event) => setReplaceBunnyVideoId(event.target.checked)} /> Replace or clear current Bunny Video ID</label>
    </>}
    {isHlsProvider(provider) && <AdminHlsVideoInfo lessonId={lesson.id} videoReady={lesson.videoReadiness[provider]} />}
    {(error || accessError) && <p className="form-error span-all" role="alert">{error || accessError}</p>}
    <button className="button button-primary" disabled={pending}>Save lesson</button>
    <button type="button" className="button button-outline" onClick={onCancel}>Cancel</button>
  </form>
}

function AdminCreateForm({ section, data, onSubmit, pending, error, onClearError }: { section: string; data: AdminData; onSubmit: (event: FormEvent<HTMLFormElement>) => void; pending: boolean; error: string; onClearError: () => void }) {
  if (section === 'students') return <p className="panel-lede">Students create their own accounts through registration. Use the row action to suspend or reactivate an account.</p>
  if (section === 'payments') return <p className="panel-lede">Students submit the bKash sender number used for payment. Verify the payment details before approving; approval grants access to that course only.</p>
  if (section === 'categories') return <form className="admin-inline-form" onSubmit={onSubmit}><label>Category name<input required name="name" maxLength={80} /></label><button className="button button-primary" disabled={pending}><Plus /> Add category</button></form>
  if (section === 'courses') return <form className="admin-inline-form course-editor-form" onSubmit={onSubmit}><label>Title<input required name="title" maxLength={160} /></label><label>Slug<input required name="slug" pattern="[a-z0-9]+(?:-[a-z0-9]+)*" /></label><label>Category<select name="category" required>{data.categories.map((category) => <option key={category.id}>{category.name}</option>)}</select></label><label>Level<input required name="level" maxLength={80} /></label><label>Instructor<input required name="instructor" maxLength={120} /></label><label>Price (BDT)<input required type="number" name="price" min="0" step="1" /></label><label>Published<select name="published"><option value="false">Draft</option><option value="true">Published</option></select></label><label className="span-all">Description<textarea required name="description" rows={3} /></label><button className="button button-primary" disabled={pending}><Plus /> Create course</button></form>
  if (section === 'lessons') return <AdminLessonCreateForm data={data} onSubmit={onSubmit} pending={pending} error={error} onClearError={onClearError} />
  if (section === 'enrollments') {
    const freeCourses = data.courses.filter((course) => course.price === 0)
    return <><p className="panel-lede">Paid course access is granted only by approving a payment request. Manual enrollment is available for free courses.</p><form className="admin-inline-form" onSubmit={onSubmit}><label>Student email<input type="email" name="email" required maxLength={254} /></label><label>Free course<select name="courseId" required disabled={!freeCourses.length}>{freeCourses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}</select></label><button className="button button-primary" disabled={pending || !freeCourses.length}><Plus /> Enroll student</button></form></>
  }
  return null
}

function getAdminRows(section: string, data: AdminData): { rows: AdminRecord[]; columns: string[] } {
  if (section === 'students') return { rows: data.students.map((item) => ({ id: item.id, name: item.name, email: item.email, phone: item.phone ?? '—', courses: item._count.enrollments, registered: formatDate(item.createdAt), active: item.active, status: item.active ? 'Active' : 'Suspended' })), columns: ['Name', 'Email', 'Phone', 'Courses', 'Registered', 'Status'] }
  if (section === 'courses') return { rows: data.courses.map((item) => ({ id: item.id, title: item.title, slug: item.slug, category: item.category, price: item.price, lessons: item._count.lessons, enrollments: item._count.enrollments, published: item.published, status: item.published ? 'Published' : 'Draft' })), columns: ['Title', 'Slug', 'Category', 'Price', 'Lessons', 'Enrollments', 'Status'] }
  if (section === 'categories') return { rows: data.categories.map((item) => ({ id: item.id, name: item.name, created: formatDate(item.createdAt) })), columns: ['Name', 'Created'] }
  if (section === 'lessons') return { rows: data.lessons.map((item) => ({ id: item.id, course: item.courseTitle, title: item.title, position: item.position, provider: item.provider, preview: item.isPreview ? 'Preview' : 'Full lesson', videoReady: item.videoReady })), columns: ['Lesson ID', 'Course', 'Title', 'Position', 'Provider', 'Access', 'Video status'] }
  if (section === 'enrollments') return { rows: data.enrollments.map((item) => ({ id: item.id, student: item.user.name, email: item.user.email, course: item.course.title, enrolled: formatDate(item.createdAt) })), columns: ['Student', 'Email', 'Course', 'Enrolled'] }
  if (section === 'payments') return { rows: data.payments.map((item) => ({ id: item.id, reference: item.senderPhone ?? item.reference ?? '—', paymentNumber: item.senderPhone ?? (item.reference ? `Legacy TrxID: ${item.reference}` : '—'), student: item.user.name, phone: item.user.phone ?? '—', course: item.course.title, amount: item.amount, status: item.status, overdue: item.overdue, verificationDueAt: item.verificationDueAt, created: formatDate(item.createdAt) })), columns: ['Paid from bKash', 'Student', 'Phone', 'Course', 'Amount (BDT)', 'Status', 'Verify by', 'Created'] }
  return { rows: [], columns: [] }
}

function columnKey(label: string) {
  const keys: Record<string, string> = { Name: 'name', Email: 'email', Phone: 'phone', Courses: 'courses', Registered: 'registered', Title: 'title', Slug: 'slug', Category: 'category', Price: 'price', Lessons: 'lessons', Enrollments: 'enrollments', Created: 'created', Course: 'course', Position: 'position', Provider: 'provider', 'Video status': 'videoReady', Access: 'preview', Student: 'student', Enrolled: 'enrolled', Reference: 'reference', 'Paid from bKash': 'paymentNumber', Amount: 'amount', 'Amount (BDT)': 'amount', Status: 'status', 'Verify by': 'verificationDueAt' }
  return keys[label] ?? label.toLowerCase()
}

function formatAdminValue(value: string | number | boolean | null) {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  return value == null ? '' : String(value)
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part.charAt(0).toUpperCase()).join('') || '?'
}

function formatDate(value: string) {
  return new Date(value).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' })
}

function titleCase(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1)
}
