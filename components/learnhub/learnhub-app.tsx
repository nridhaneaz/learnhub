'use client'

import { usePathname } from 'next/navigation'
import { SiteHeader } from './site-header'
import { HomePage, AboutPage, ContactPage, GalleryPage, AuthPage, NotFoundPage } from './public-pages'

export function LearnHubApp({ callbackUrl, resetToken, verificationToken, passwordResetSuccess }: {
  callbackUrl?: string
  resetToken?: string
  verificationToken?: string
  passwordResetSuccess?: boolean
}) {
  const pathname = usePathname()
  const segments = pathname.split('/').filter(Boolean)
  const top = segments[0]

  let page
  if (!top) page = <HomePage />
  else if (top === 'courses' || top === 'classroom') page = <NotFoundPage />
  else if (top === 'about') page = <AboutPage />
  else if (top === 'contact') page = <ContactPage />
  else if (top === 'gallery') page = <GalleryPage />
  else if (['login', 'register', 'forgot-password', 'reset-password', 'verify-email'].includes(top)) {
    page = <AuthPage
      mode={top as 'login' | 'register' | 'forgot-password' | 'reset-password' | 'verify-email'}
      callbackUrl={callbackUrl}
      resetToken={resetToken}
      verificationToken={verificationToken}
      passwordResetSuccess={passwordResetSuccess}
    />
  }
  else page = <NotFoundPage />

  return <><SiteHeader />{page}</>
}
