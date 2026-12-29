'use client'

import { signOut, useSession } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import { toast } from 'sonner'
import type { ReactNode } from 'react'
import { adminRoutes } from '@/lib/routes'

export function LogoutButton({
  className,
  children = 'Log out',
  label = 'Log out',
  audience = 'student',
  onLoggedOut,
}: {
  className: string
  children?: ReactNode
  label?: string
  audience?: 'student' | 'admin'
  onLoggedOut?: () => void
}) {
  const router = useRouter()
  const [pending, setPending] = useState(false)
  const { status } = useSession()
  if (status !== 'authenticated') return null

  const logout = async () => {
    if (pending) return
    setPending(true)
    try {
      await signOut({ redirect: false })
      toast.success(audience === 'admin' ? 'Admin logged out.' : 'Logged out successfully.')
      onLoggedOut?.()
      router.replace(audience === 'admin' ? adminRoutes.login() : '/')
      router.refresh()
    } catch {
      toast.error('Could not log out. Please try again.')
      setPending(false)
    }
  }

  return (
    <button
      type="button"
      className={className}
      aria-label={label}
      title={label}
      disabled={pending}
      onClick={() => void logout()}
    >
      {children}
    </button>
  )
}
