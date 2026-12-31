'use client'
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'

/**
 * Traductions. Le texte français sert de clé : t('Panier') cherche « Panier » dans lib/lang/<langue>.json.
 * Pour ajouter une langue : créer son fichier JSON, puis l'ajouter dans LANGS et dans load.
 */
export const LANGS: Record<string, string> = {
  fr: 'Français',
  en: 'English',
  es: 'Español',
  pt: 'Português',
  de: 'Deutsch',
  ar: 'العربية',
  zh: '中文',
}
const load: Record<string, () => Promise<{ default: Record<string, string> }>> = {
  en: () => import('./lang/en.json'),
  es: () => import('./lang/es.json'),
  pt: () => import('./lang/pt.json'),
  de: () => import('./lang/de.json'),
  ar: () => import('./lang/ar.json'),
  zh: () => import('./lang/zh.json'),
}
type I18n = {
  lang: string
  setLang: (l: string) => void
  t: (fr: string, v?: Record<string, string | number>) => string
  n: (v: any, digits?: number) => string
  money: (v: any) => string
  date: (v: any, o?: Intl.DateTimeFormatOptions) => string
}
const Ctx = createContext<I18n>(null as unknown as I18n)
export const useI18n = () => useContext(Ctx)

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, set] = useState('fr')
  const [dict, setDict] = useState<Record<string, string>>({})
  // Le fichier d'une langue n'est téléchargé que si on la choisit.
  const setLang = async (l: string) => {
    if (!LANGS[l]) return
    // Ce qui manque dans une langue est affiché en anglais, plutôt qu'en français.
    if (l === 'fr') setDict({})
    else {
      const [en, own] = await Promise.all([load.en(), load[l]()])
      setDict({ ...en.default, ...own.default })
    }
    set(l)
    try {
      localStorage.setItem('lang', l)
    } catch {
      /* stockage refusé */
    }
  }
  useEffect(() => {
    try {
      const l = localStorage.getItem('lang')
      if (l && l !== 'fr') setLang(l)
    } catch {
      /* stockage refusé */
    }
  }, [])
  useEffect(() => {
    document.documentElement.lang = lang
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  }, [lang])
  const locale = lang === 'ar' ? 'ar-u-nu-latn' : lang
  const t: I18n['t'] = (fr, v) => {
    let s = dict[fr] || fr
    if (v) for (const k in v) s = s.replace(`{${k}}`, String(v[k]))
    return s
  }
  // Nombres, montants et dates écrits selon la langue.
  const n: I18n['n'] = (v, d = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: d }).format(Number(v ?? 0))
  const money: I18n['money'] = v => n(v) + ' FCFA'
  const date: I18n['date'] = (v, o = { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) =>
    v ? new Intl.DateTimeFormat(locale, o).format(new Date(String(v).length === 10 ? v + 'T12:00' : v)) : '–'
  return <Ctx.Provider value={{ lang, setLang, t, n, money, date }}>{children}</Ctx.Provider>
}
