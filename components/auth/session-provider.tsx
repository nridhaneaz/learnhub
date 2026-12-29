'use client'

import { SessionProvider as NextAuthSessionProvider } from 'next-auth/react'
import type { Session } from 'next-auth'
import { usePathname } from 'next/navigation'
import { adminRoutes } from '@/lib/routes'

export function SessionProvider({
  children,
  studentSession,
  adminSession,
}: {
  children: React.ReactNode
  studentSession: Session | null
  adminSession: Session | null
}) {
  const pathname = usePathname()
  const isAdminArea = pathname ? adminRoutes.isPath(pathname) : false
  const basePath = isAdminArea ? '/api/admin-auth' : '/api/auth'
  const session = isAdminArea ? adminSession : studentSession

  return (
    <NextAuthSessionProvider key={basePath} basePath={basePath} session={session}>
      {children}
    </NextAuthSessionProvider>
  )
}
