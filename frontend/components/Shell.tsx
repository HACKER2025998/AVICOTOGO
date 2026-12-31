'use client'
/**
 * Coque de l'espace équipe : menu selon le rôle, barre du bas sur téléphone, rail sur ordinateur, alertes.
 * Elle cache les écrans interdits, mais la vraie protection est dans l'API (SecurityConfig.java).
 */
import {
  Bell,
  Bird,
  CalendarDays,
  Cctv,
  Database,
  Drone,
  Ellipsis,
  House,
  LogOut,
  Package,
  ReceiptText,
  Bike,
  ShoppingBag,
  Sprout,
  Thermometer,
  TrendingUp,
  UserRound,
  Users,
  Warehouse,
  Wheat,
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState, type ReactNode } from 'react'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
import { HOME, useSession } from './Session'
import InstallApp from './Install'
import { Brand, LangPicker } from './Site'
import { Empty, Loading, Sheet, Tag, useAction } from './ui'
import { api } from '@/lib/api'

type Item = [string, string, typeof House, string]
/** Lien, nom, icône, rôles : A admin, D directeur, G agronome, C comptable, L livreur. */
const NAV: Item[] = [
  ['/ferme', 'Ferme', House, 'ADG'],
  ['/finance', 'Finances', TrendingUp, 'DAC'],
  ['/finance/caisse', 'Caisse', ReceiptText, 'AC'],
  ['/ferme/animaux', 'Animaux', Bird, 'ADG'],
  ['/finance/commandes', 'Commandes', ShoppingBag, 'ADC'],
  ['/livraison', 'Livraisons', Bike, 'AL'],
  ['/ferme/chambres', 'Chambres', Thermometer, 'ADG'],
  ['/stock', 'Stock', Warehouse, 'ADGC'],
  ['/ferme/planning', 'Planning', CalendarDays, 'ADG'],
  ['/ferme/aliments', 'Aliments', Wheat, 'ADG'],
  ['/ferme/cultures', 'Cultures', Sprout, 'ADG'],
  ['/ferme/cameras', 'Caméras', Cctv, 'ADG'],
  ['/ferme/drone', 'Drone', Drone, 'ADG'],
  ['/finance/journal', 'Journal et budget', Package, 'ADC'],
  ['/admin/equipe', 'Activité', Users, 'AD'],
  ['/admin', 'Administration', Database, 'A'],
]
// Rôle en base → lettre utilisée dans NAV.
const KEY: Record<string, string> = { ADMIN: 'A', DG: 'D', AGRONOMIST: 'G', ACCOUNTANT: 'C', DRIVER: 'L' }
// Les quatre écrans de la barre du bas ; le reste est sous « Plus ».
const MAIN: Record<string, string[]> = {
  ADMIN: ['/ferme', '/finance', '/admin', '/admin/equipe'],
  DG: ['/ferme', '/finance', '/ferme/drone', '/admin/equipe'],
  AGRONOMIST: ['/ferme', '/ferme/animaux', '/ferme/planning', '/ferme/drone'],
  ACCOUNTANT: ['/finance', '/finance/caisse', '/finance/commandes', '/stock'],
  DRIVER: ['/livraison'],
}

// Le DG voit tout mais n'a aucun bouton d'action.
export const useCanWrite = () => useSession().me?.role !== 'DG'

export default function Shell({ title, side, children }: { title: string; side?: ReactNode; children: ReactNode }) {
  const { me, logout } = useSession(),
    { t, date } = useI18n(),
    path = usePathname(),
    router = useRouter(),
    [more, setMore] = useState(false),
    [bell, setBell] = useState(false)
  const k = me ? KEY[me.role] : '',
    mine = NAV.filter(n => k && n[3].includes(k)),
    ok = path === '/profil' || mine.some(n => n[0] === path),
    farm = !!k && 'ADG'.includes(k)
  const { data: alerts, reload } = useApi<Row[]>(farm ? '/farm/alerts' : null, 30),
    { run } = useAction()
  // Pas connecté : page de connexion. Écran interdit à ce rôle : retour à sa page d'accueil.
  useEffect(() => {
    if (me === null) router.replace('/equipe?retour=' + path)
    else if (me && !ok) router.replace(HOME[me.role])
  }, [me, ok, path, router])
  useEffect(() => {
    document.title = t(title) + ' · AVICOTOGO'
  }, [title, t])
  if (!me || !ok) return <Loading />
  const main = MAIN[me.role].map(h => mine.find(n => n[0] === h)!),
    cur = (h: string) => (h === path ? ('page' as const) : undefined)
  return (
    <div className="staff">
      <nav className="side noprint" aria-label={t('Menu')}>
        <Brand href={HOME[me.role]} />
        {mine.map(([h, n, I]) => (
          <Link key={h} href={h} aria-current={cur(h)}>
            <I size={20} />
            {t(n)}
          </Link>
        ))}
        <Link href="/profil" aria-current={cur('/profil')}>
          <UserRound size={20} />
          {t('Profil')}
        </Link>
        <button
          onClick={async () => {
            await logout()
            router.replace('/equipe')
          }}
        >
          <LogOut size={20} />
          {t('Se déconnecter')}
        </button>
      </nav>
      <main className="shell">
        <div className="top noprint">
          <h1 className="grow">{t(title)}</h1>
          {side}
          <LangPicker />
          {farm && (
            <button
              className="icon-btn"
              onClick={() => setBell(true)}
              aria-label={`${t('Alertes')} (${alerts?.length ?? 0})`}
            >
              <Bell size={20} />
              {!!alerts?.length && <span className="dot-n">{alerts.length}</span>}
            </button>
          )}
        </div>
        {children}
      </main>
      <nav className="nav noprint" aria-label={t('Menu')}>
        {main.map(([h, n, I]) => (
          <Link key={h} href={h} aria-current={cur(h)}>
            <I size={22} />
            <span>{t(n)}</span>
          </Link>
        ))}
        {me.role === 'DRIVER' ? (
          <Link href="/profil" aria-current={cur('/profil')}>
            <UserRound size={22} />
            <span>{t('Profil')}</span>
          </Link>
        ) : (
          <button onClick={() => setMore(true)}>
            <Ellipsis size={22} />
            <span>{t('Plus')}</span>
          </button>
        )}
      </nav>
      {more && (
        <Sheet title={t('Menu')} onClose={() => setMore(false)}>
          <p className="muted">
            {me.name} · {t(label(me.role))}
          </p>
          <div className="more" onClick={() => setMore(false)}>
            {mine.map(([h, n, I]) => (
              <Link key={h} href={h}>
                <I size={24} />
                {t(n)}
              </Link>
            ))}
            <Link href="/profil">
              <UserRound size={24} />
              {t('Profil')}
            </Link>
          </div>
          <InstallApp />
        </Sheet>
      )}
      {bell && (
        <Sheet title={t('Alertes')} onClose={() => setBell(false)}>
          {alerts?.length ? (
            <ul className="list card">
              {alerts.map(a => (
                <li key={a.id}>
                  <div className="grow">
                    <div className="row wrap tight">
                      <b>{t(a.title)}</b>
                      <Tag k={a.level} />
                    </div>
                    <p className="small muted">
                      {a.room && a.room + ' · '}
                      {t(a.detail)} · {date(a.at)}
                    </p>
                  </div>
                  {me.role !== 'DG' && (
                    <button
                      className="btn sm ghost"
                      onClick={() =>
                        run(async () => {
                          await api(`/farm/alerts/${a.id}/resolve`, 'POST')
                          await reload()
                        })
                      }
                    >
                      {t('Traitée')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <Empty>{t('Aucune alerte. Tout va bien.')}</Empty>
          )}
        </Sheet>
      )}
    </div>
  )
}
