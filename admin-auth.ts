import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { UserRole } from '@prisma/client'
import { authorizeCredentials } from '@/lib/credentials'
import { prisma } from '@/lib/prisma'
import { adminRoutes } from '@/lib/routes'

const secureCookies = process.env.NODE_ENV === 'production'
const adminCookieOptions = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: secureCookies }

export const { handlers, auth, signIn, signOut } = NextAuth({
  basePath: '/api/admin-auth',
  session: { strategy: 'jwt' },
  pages: { signIn: adminRoutes.login() },
  cookies: {
    sessionToken: { name: 'learnhub.admin.session-token', options: adminCookieOptions },
    callbackUrl: { name: 'learnhub.admin.callback-url', options: { ...adminCookieOptions, httpOnly: false } },
    csrfToken: { name: 'learnhub.admin.csrf-token', options: { ...adminCookieOptions, httpOnly: false } },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Admin email address', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: (credentials) => authorizeCredentials(credentials, UserRole.admin),
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.sub = user.id
        token.role = user.role
      }

      if (trigger === 'update' && token.sub) {
        const currentUser = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { name: true, role: true, active: true },
        })
        if (currentUser?.active && currentUser.role === UserRole.admin) {
          token.name = currentUser.name
          token.role = currentUser.role
        }
      }

      return token
    },
    session({ session, token }) {
      if (session.user && token.sub && token.role === UserRole.admin) {
        session.user.id = token.sub
        session.user.role = UserRole.admin
      }
      return session
    },
  },
})
