'use client'

import { signIn } from 'next-auth/react'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { FormEvent, useState } from 'react'
import { toast } from 'sonner'
import { adminRoutes } from '@/lib/routes'

type AuthFormProps = {
  mode: 'login' | 'register'
  audience?: 'student' | 'admin'
  callbackUrl?: string
}

function getSafeCallbackUrl(callbackUrl: string | undefined, audience: 'student' | 'admin') {
  const fallback = audience === 'admin' ? adminRoutes.overview() : '/dashboard'
  if (!callbackUrl) {
    return fallback
  }

  try {
    const url = new URL(callbackUrl, window.location.origin)
    if (url.origin !== window.location.origin) return fallback
    const destination = `${url.pathname}${url.search}${url.hash}`
    if (audience === 'admin' && (!adminRoutes.isPath(url.pathname) || url.pathname === adminRoutes.login())) return fallback
    if (audience === 'student' && adminRoutes.isPath(url.pathname)) return fallback
    return destination
  } catch {
    return fallback
  }
}

export function AuthForm({ mode, audience = 'student', callbackUrl }: AuthFormProps) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [verificationRequired, setVerificationRequired] = useState(false)
  const [pending, setPending] = useState(false)
  const [passwordVisible, setPasswordVisible] = useState(false)

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setVerificationRequired(false)
    setPending(true)

    const form = event.currentTarget
    const formData = new FormData(form)
    const email = String(formData.get('email') ?? '')
    const password = String(formData.get('password') ?? '')

    try {
      if (mode === 'register' && audience === 'student') {
        const response = await fetch('/api/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: String(formData.get('name') ?? ''),
            phone: String(formData.get('phone') ?? ''),
            email,
            password,
          }),
        })
        const result: { error?: string } = await response.json()

        if (!response.ok) {
          const message = result.error ?? 'We could not create your account. Please try again.'
          setError(message)
          toast.error(message)
          return
        }

        toast.success('Check your email for a verification link before logging in.')
        form.reset()
        return
      }

      const result = await signIn('credentials', { email, password, redirect: false })
      if (!result || result.error) {
        if (mode === 'login' && result?.code === 'email_not_verified') {
          const message = 'Please verify your email before logging in.'
          setVerificationRequired(true)
          setError(message)
          return
        }
        const message = mode === 'login'
          ? 'Email or password is incorrect. Please try again.'
          : 'Your account was created, but automatic sign in failed. Please log in.'
        setError(message)
        toast.error(message)
        return
      }

      toast.success(mode === 'login' ? 'Logged in successfully.' : 'Account created successfully.')
      router.replace(getSafeCallbackUrl(callbackUrl, audience))
      router.refresh()
    } catch {
      const message = 'We could not complete your request. Please try again.'
      setError(message)
      toast.error(message)
    } finally {
      setPending(false)
    }
  }

  return (
    <form className="auth-form" onSubmit={submit}>
      {mode === 'register' && (
        <label>
          Full name
          <input required name="name" autoComplete="name" maxLength={100} placeholder="Your name" />
        </label>
      )}
      {mode === 'register' && (
        <label>
          Phone number
          <input required type="tel" name="phone" autoComplete="tel" inputMode="tel" maxLength={24} placeholder="+880 1XXXXXXXXX" />
        </label>
      )}
      <label>
        Email address
        <input required type="email" name="email" autoComplete="email" maxLength={254} placeholder="you@example.com" />
      </label>
      <label>
        Password
        <span className="password-input-wrap">
          <input required type={passwordVisible ? 'text' : 'password'} name="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} minLength={8} maxLength={128} placeholder="At least 8 characters" />
          <button
            className="password-toggle"
            type="button"
            aria-label={passwordVisible ? 'Hide password' : 'Show password'}
            aria-pressed={passwordVisible}
            onClick={() => setPasswordVisible((visible) => !visible)}
          >
            {passwordVisible ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </button>
        </span>
      </label>
      {mode === 'login' && <Link className="forgot-link" href="/forgot-password">Forgot password?</Link>}
      {error && <p className="auth-subtitle" role="alert" aria-live="polite">
        {error}{verificationRequired && <> <Link href="/verify-email">Resend verification email</Link></>}
      </p>}
      <button className="button button-primary button-large" type="submit" disabled={pending}>
        {pending ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create my account'} <ArrowRight />
      </button>
    </form>
  )
}
