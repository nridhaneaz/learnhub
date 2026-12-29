'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { Toaster } from 'sonner'

type ThemeContextValue = {
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: 'light' | 'dark') => void
}

const ThemeContext = createContext<ThemeContextValue>({
  resolvedTheme: 'light',
  setTheme: () => {},
})

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<'light' | 'dark'>('light')

  useEffect(() => {
    const storedTheme = window.localStorage.getItem('theme')
    if (storedTheme === 'light' || storedTheme === 'dark') {
      setThemeState(storedTheme)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark')
  }, [theme])

  const setTheme = useCallback((nextTheme: 'light' | 'dark') => {
    window.localStorage.setItem('theme', nextTheme)
    setThemeState(nextTheme)
  }, [])

  const value = useMemo(() => ({ resolvedTheme: theme, setTheme }), [theme, setTheme])

  return (
    <ThemeContext.Provider value={value}>
      {children}
      <Toaster position="top-right" richColors closeButton />
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
