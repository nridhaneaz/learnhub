import { NextResponse } from 'next/server'
import { auth } from '@/admin-auth'
import { adminRoutes } from '@/lib/routes'

export default auth((request) => {
  if (request.nextUrl.pathname === adminRoutes.login()) return
  if (request.auth?.user?.role === 'admin') return

  const callbackUrl = `${request.nextUrl.pathname}${request.nextUrl.search}`
  return NextResponse.redirect(new URL(adminRoutes.login(callbackUrl), request.url))
})

export const config = {
  matcher: ['/admin/:path*'],
}
