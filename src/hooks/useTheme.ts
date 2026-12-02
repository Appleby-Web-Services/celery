import { useState, useEffect, useCallback } from 'react'

export type Theme = 'light' | 'dark' | 'auto'

const STORAGE_KEY = 'celery-theme'

function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

/* The page background in each theme: MARK_COLORS.cream and .forest, and the
   two theme-color tags in index.html. */
const CHROME = { light: '#fbf9f5', dark: '#071009' } as const

function applyTheme(theme: Theme) {
  const resolvedTheme = theme === 'auto' ? getSystemTheme() : theme
  document.documentElement.classList.toggle('dark', resolvedTheme === 'dark')
  /* The browser picks a theme-color tag by the system scheme. When the theme
     is forced the other way, both tags take the forced colour, so a dark page
     does not sit under a cream address bar. */
  document
    .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    .forEach((meta) => {
      const own = meta.media.includes('dark') ? 'dark' : 'light'
      meta.content = CHROME[theme === 'auto' ? own : resolvedTheme]
    })
}

export function useTheme() {
  const [theme, setThemeState] = useState<Theme>(() => {
    const stored = localStorage.getItem(STORAGE_KEY) as Theme | null
    return stored ?? 'auto'
  })

  const setTheme = useCallback((newTheme: Theme) => {
    setThemeState(newTheme)
    localStorage.setItem(STORAGE_KEY, newTheme)
    applyTheme(newTheme)
  }, [])

  // Apply theme on mount and when system preference changes
  useEffect(() => {
    applyTheme(theme)

    if (theme === 'auto') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
      const handler = () => applyTheme('auto')
      mediaQuery.addEventListener('change', handler)
      return () => mediaQuery.removeEventListener('change', handler)
    }
  }, [theme])

  return { theme, setTheme }
}
