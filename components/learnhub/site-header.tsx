'use client'

import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { GraduationCap, Menu, Moon, Search, Sun, X } from 'lucide-react'
import { LogoutButton } from '@/components/auth/logout-button'
import { adminRoutes } from '@/lib/routes'
import { useTheme } from './theme-provider'

const links = [
  { href: '/', label: 'Home' },
  { href: '/courses', label: 'Courses' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
]

export function Brand({ light = false, href = '/', ariaLabel = 'LearnHub home' }: {
  light?: boolean
  href?: string
  ariaLabel?: string
}) {
  return (
    <Link href={href} className={`brand ${light ? 'brand-light' : ''}`} aria-label={ariaLabel}>
      <span className="brand-mark"><GraduationCap aria-hidden="true" /></span>
      <span>Learn<span className="brand-accent">Hub</span></span>
    </Link>
  )
}

export function SiteHeader() {
  const pathname = usePathname()
  const { resolvedTheme, setTheme } = useTheme()
  const { data: session, status } = useSession()
  const [menuOpen, setMenuOpen] = useState(false)
  const isDashboard = pathname.startsWith('/dashboard') || adminRoutes.isPath(pathname) || pathname.startsWith('/classroom')

  if (isDashboard) return null

  return (
    <header className="site-header">
      <div className="header-inner">
        <Brand />
        <nav className="desktop-nav" aria-label="Main navigation">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className={pathname === link.href ? 'nav-link active' : 'nav-link'}>{link.label}</Link>
          ))}
        </nav>
        <div className="header-actions">
          <Link href="/courses" className="icon-button search-action" aria-label="Search courses"><Search /></Link>
          <button className="icon-button" aria-label={`Switch to ${resolvedTheme === 'dark' ? 'light' : 'dark'} mode`} onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
            {resolvedTheme === 'dark' ? <Sun /> : <Moon />}
          </button>
          {status === 'authenticated' ? <>
            <Link href="/dashboard" className="button button-primary header-cta">My learning</Link>
            <LogoutButton className="button button-ghost header-login" />
          </> : <>
            <Link href="/login" className="button button-ghost header-login">Log in</Link>
            <Link href="/register" className="button button-primary header-cta">Get started</Link>
          </>}
          <button className="icon-button menu-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
        </div>
      </div>
      {menuOpen && <nav className="mobile-nav" aria-label="Mobile navigation">{links.map((link) => <Link key={link.href} href={link.href} onClick={() => setMenuOpen(false)}>{link.label}</Link>)}{status === 'authenticated' ? <><Link href="/dashboard" onClick={() => setMenuOpen(false)}>My learning</Link><LogoutButton className="mobile-nav-logout" onLoggedOut={() => setMenuOpen(false)} /></> : <><Link href="/login" onClick={() => setMenuOpen(false)}>Log in</Link><Link href="/register" onClick={() => setMenuOpen(false)}>Get started</Link></>}</nav>}
    </header>
  )
}
