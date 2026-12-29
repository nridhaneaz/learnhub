import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { UserRole } from '@prisma/client'
import { authorizeCredentials } from '@/lib/credentials'
import { prisma } from '@/lib/prisma'

const secureCookies = process.env.NODE_ENV === 'production'
const studentCookieOptions = { httpOnly: true, sameSite: 'lax' as const, path: '/', secure: secureCookies }

export const { handlers, signIn, signOut, auth } = NextAuth({
  basePath: '/api/auth',
  session: { strategy: 'jwt' },
  cookies: {
    sessionToken: { name: 'learnhub.student.session-token', options: studentCookieOptions },
    callbackUrl: { name: 'learnhub.student.callback-url', options: { ...studentCookieOptions, httpOnly: false } },
    csrfToken: { name: 'learnhub.student.csrf-token', options: { ...studentCookieOptions, httpOnly: false } },
  },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email address', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: (credentials) => authorizeCredentials(credentials, UserRole.student),
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        token.sub = user.id
        token.role = user.role
      }

      if (token.sub) {
        const currentUser = await prisma.user.findUnique({
          where: { id: token.sub },
          select: { name: true, role: true, active: true, passwordChangedAt: true },
        })

        if (!user && currentUser?.passwordChangedAt) {
          const passwordChangedAtSeconds = Math.floor(currentUser.passwordChangedAt.getTime() / 1000)
          if (typeof token.iat !== 'number' || token.iat < passwordChangedAtSeconds) return null
        }

        if (trigger === 'update' && currentUser?.active && currentUser.role === UserRole.student) {
          token.name = currentUser.name
          token.role = currentUser.role
        }
      }

      return token
    },
    session({ session, token }) {
      if (session.user && token.sub && token.role === UserRole.student) {
        session.user.id = token.sub
        session.user.role = UserRole.student
      }

      return session
    },
  },
})
