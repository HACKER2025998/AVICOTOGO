'use client'
/** État partagé par toutes les pages : personne connectée, réglages publics, panier. Enregistre aussi le service worker. */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { api, type Row } from '@/lib/api'
import { I18nProvider } from '@/lib/i18n'
import { OfflineBanner } from './Install'
import { ToastProvider } from './ui'

type Line = { id: number; qty: number }
type S = {
  me: Row | null | undefined
  refresh: () => Promise<Row | null>
  logout: () => Promise<void>
  config: Row | null
  cart: Line[]
  setQty: (id: number, qty: number) => void
  clear: () => void
}
const Ctx = createContext<S>(null as unknown as S)
export const useSession = () => useContext(Ctx)
// Page d'arrivée de chaque rôle.
export const HOME: Record<string, string> = {
  ADMIN: '/ferme',
  DG: '/ferme',
  AGRONOMIST: '/ferme',
  ACCOUNTANT: '/finance',
  DRIVER: '/livraison',
  CLIENT: '/',
}

export default function Providers({ children }: { children: ReactNode }) {
  const [me, setMe] = useState<Row | null | undefined>(undefined),
    [config, setConfig] = useState<Row | null>(null),
    [cart, setCart] = useState<Line[]>([])
  // Demande à l'API qui est connecté. null : personne ; undefined : on ne sait pas encore.
  const refresh = useCallback(async () => {
    try {
      const m = await api<Row>('/me')
      setMe(m)
      return m
    } catch {
      setMe(null)
      return null
    }
  }, [])
  useEffect(() => {
    refresh()
    api('/public/config')
      .then(setConfig)
      .catch(() => {})
    try {
      const c = JSON.parse(localStorage.getItem('cart') ?? '[]')
      if (Array.isArray(c)) setCart(c.filter(l => Number.isInteger(l?.id) && l.qty > 0))
    } catch {
      /* panier illisible */
    }
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production')
      navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [refresh])
  // Le panier reste sur l'appareil, même sans compte et sans réseau.
  const save = (c: Line[]) => {
    setCart(c)
    try {
      localStorage.setItem('cart', JSON.stringify(c))
    } catch {
      /* stockage refusé */
    }
  }
  const setQty = (id: number, qty: number) =>
    save(
      qty <= 0
        ? cart.filter(l => l.id !== id)
        : cart.some(l => l.id === id)
          ? cart.map(l => (l.id === id ? { id, qty } : l))
          : [...cart, { id, qty }],
    )
  // Ferme la session côté serveur, puis oublie la personne à l'écran.
  const logout = async () => {
    await api('/auth/logout', 'POST').catch(() => {})
    setMe(null)
  }
  return (
    <I18nProvider>
      <Ctx.Provider value={{ me, refresh, logout, config, cart, setQty, clear: () => save([]) }}>
        <ToastProvider>
          <OfflineBanner />
          {children}
        </ToastProvider>
      </Ctx.Provider>
    </I18nProvider>
  )
}
