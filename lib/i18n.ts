// Translations for the display and the phone remote. Strings are written in
// English in the code and looked up here; anything not translated yet shows
// in English. `{name}` marks a value filled in at run time.
'use client'
import { createContext, useCallback, useContext } from 'react'
import type { Language } from './settings'
import { ES } from './i18n-es'

export type Vars = Record<string, string | number>

export function translate(lang: Language, s: string, vars?: Vars): string {
  const out = lang === 'es' ? ES[s] ?? s : s
  return vars ? out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : out
}

export const LanguageContext = createContext<Language>('en')

/** `t('Next match')`, `t('{n} of {total} done', { n, total })` in the display's language. */
export function useT() {
  const lang = useContext(LanguageContext)
  return useCallback((s: string, vars?: Vars) => translate(lang, s, vars), [lang])
}

export const LANGUAGES: { id: Language; name: string }[] = [
  { id: 'en', name: 'English' },
  { id: 'es', name: 'Español' },
]

/** BCP 47 tag for dates and numbers. */
export const localeOf = (lang: Language) => (lang === 'es' ? 'es' : 'en-US')

export const useLang = () => useContext(LanguageContext)

/** "Qualification 12" → "Clasificatoria 12", and the playoff names. Unknown names stay as they are. */
export function matchName(lang: Language, longLabel: string): string {
  if (lang !== 'es') return longLabel
  return longLabel
    .replace(/^Qualification (\d+)$/, 'Clasificatoria $1')
    .replace(/^Semifinal (\d+) match (\d+)$/i, 'Semifinal $1, partido $2')
    .replace(/^Playoff match (\d+), game (\d+)$/, 'Eliminatoria $1, juego $2')
    .replace(/^Playoff match (\d+)$/, 'Eliminatoria $1')
    .replace(/^Final (\d+)$/, 'Final $1')
    .replace(/^Match (\d+)$/, 'Partido $1')
}

/** 1st, 2nd... in English; 1.º, 2.º in Spanish. */
export function ordinalIn(lang: Language, n: number): string {
  if (lang === 'es') return `${n}.º`
  const s = ['th', 'st', 'nd', 'rd']
  const v = n % 100
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`
}

export type TFn = (s: string, vars?: Vars) => string
