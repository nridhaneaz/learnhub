import type { Metadata, Viewport } from 'next'
import { auth } from '@/auth'
import { auth as adminAuth } from '@/admin-auth'
import { SessionProvider } from '@/components/auth/session-provider'
import { ThemeProvider } from '@/components/learnhub/theme-provider'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'LearnHub — English for real life',
    template: '%s | LearnHub',
  },
  description: 'Learn English with expert teachers, practical lessons, and a community cheering you on. Find your voice and open your world with LearnHub.',
  generator: 'v0.app',
  applicationName: 'LearnHub',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f7f8fc' },
    { media: '(prefers-color-scheme: dark)', color: '#101327' },
  ],
}

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const [studentSession, adminSession] = await Promise.all([auth(), adminAuth()])

  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased">
        <ThemeProvider>
          <SessionProvider studentSession={studentSession} adminSession={adminSession}>
            {children}
          </SessionProvider>
        </ThemeProvider>
      </body>
    </html>
  )
}
