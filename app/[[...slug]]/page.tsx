import type { ReactNode } from 'react'
import { redirect } from 'next/navigation'
import { getCurrentAdminDatabaseUser, getCurrentDatabaseUser } from '@/lib/auth-guards'
import { LearnHubApp } from '@/components/learnhub/learnhub-app'
import { ClassroomServer, CourseDetailServer, CourseListServer } from '@/components/learnhub/database-pages'
import { AdminDashboardServer, StudentDashboardServer } from '@/components/learnhub/database-portals'
import { WhatsAppContact } from '@/components/learnhub/whatsapp-contact'
import { adminRoutes } from '@/lib/routes'

export default async function RoutePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug?: string[] }>
  searchParams: Promise<{
    callbackUrl?: string | string[]
    category?: string | string[]
    token?: string | string[]
    passwordReset?: string | string[]
  }>
}) {
  const [{ slug = [] }, query] = await Promise.all([params, searchParams])
  const requestedCallbackUrl = Array.isArray(query.callbackUrl) ? query.callbackUrl[0] : query.callbackUrl
  const callbackUrl = requestedCallbackUrl
  const requestedCategory = Array.isArray(query.category) ? query.category[0] : query.category
  const requestedToken = Array.isArray(query.token) ? query.token[0] : query.token
  const resetToken = slug[0] === 'reset-password' ? requestedToken : undefined
  const verificationToken = slug[0] === 'verify-email' ? requestedToken : undefined
  const passwordResetSuccess = query.passwordReset === 'success'

  if (slug.length === 1 && (slug[0] === 'login' || slug[0] === 'register')) {
    const [student, admin] = await Promise.all([
      getCurrentDatabaseUser(),
      getCurrentAdminDatabaseUser(),
    ])
    if (student) redirect('/dashboard')
    if (admin) redirect(adminRoutes.overview())
  }

  let page: ReactNode
  if (slug[0] === 'courses' && slug.length === 1) page = <CourseListServer category={requestedCategory} />
  else if (slug[0] === 'courses' && slug.length === 2) page = <CourseDetailServer slug={slug[1]} />
  else if (slug[0] === 'dashboard') page = <StudentDashboardServer section={slug[1] ?? 'overview'} />
  else if (slug[0] === 'admin') page = <AdminDashboardServer section={slug[1] ?? 'overview'} />
  else if (slug[0] === 'classroom' && slug.length <= 2) {
    page = <ClassroomServer slug={slug[1] ?? 'spoken-english'} />
  } else {
    page = <LearnHubApp callbackUrl={callbackUrl} resetToken={resetToken} verificationToken={verificationToken} passwordResetSuccess={passwordResetSuccess} />
  }

  return <>{page}{slug[0] !== 'admin' && <WhatsAppContact />}</>
}
