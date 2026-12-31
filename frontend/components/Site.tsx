'use client'
/** Coque du site public et choix de la langue. */
import { Globe, House, LayoutDashboard, Package, ShoppingBasket, Store, User } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { type ReactNode } from 'react'
import { LANGS, useI18n } from '@/lib/i18n'
import InstallApp from './Install'
import { HOME, useSession } from './Session'

// Choix de la langue, gardé sur l'appareil.
export function LangPicker() {
  const { lang, setLang, t } = useI18n()
  return (
    <label
      className="icon-btn"
      style={{ width: 'auto', padding: '0 12px', display: 'flex', gap: 6, alignItems: 'center' }}
    >
      <Globe size={18} aria-hidden />
      <select
        aria-label={t('Langue')}
        value={lang}
        onChange={e => setLang(e.target.value)}
        style={{ border: 0, background: 'none', maxWidth: 84, minHeight: 40 }}
      >
        {Object.entries(LANGS).map(([k, n]) => (
          <option key={k} value={k}>
            {n}
          </option>
        ))}
      </select>
    </label>
  )
}
// Logo et nom.
export const Brand = ({ href = '/' }: { href?: string }) => (
  <Link href={href} className="brand">
    <img src="/logo.svg" alt="" />
    AVICOTOGO
  </Link>
)

/** Coque du site public : la barre du bas sur téléphone, les liens en haut sur ordinateur. */
export default function Site({ children, footer }: { children: ReactNode; footer?: boolean }) {
  const { me, cart, config } = useSession(),
    { t } = useI18n(),
    path = usePathname(),
    count = cart.reduce((s, l) => s + l.qty, 0),
    staff = me && me.role !== 'CLIENT'
  const links: [string, string, typeof House, number?][] = [
    ['/', t('Accueil'), House],
    ['/boutique', t('Boutique'), Store],
    ['/panier', t('Panier'), ShoppingBasket, count],
    staff ? [HOME[me.role], t('Espace équipe'), LayoutDashboard] : ['/commandes', t('Commandes'), Package],
    [me === null ? '/connexion' : '/profil', me ? t('Profil') : t('Connexion'), User],
  ]
  return (
    <div className="client">
      <header className="site-top">
        <div>
          <Brand />
          <nav className="site-links" aria-label={t('Menu')}>
            {links.map(([h, n, , c]) => (
              <Link key={h} href={h}>
                {n}
                {c ? ` (${c})` : ''}
              </Link>
            ))}
          </nav>
          <span style={{ marginInlineStart: 'auto' }} />
          <LangPicker />
        </div>
      </header>
      <main className="site">{children}</main>
      {footer && (
        <footer className="footer">
          <div>
            <div className="stack">
              <b style={{ fontSize: 20 }}>{config?.farm_name ?? 'AVICOTOGO'}</b>
              <span>{config?.farm_address}</span>
              {config?.farm_phone && <a href={`tel:${config.farm_phone}`}>{config.farm_phone}</a>}
              {config?.farm_email && <a href={`mailto:${config.farm_email}`}>{config.farm_email}</a>}
            </div>
            <div className="stack">
              <Link href="/boutique">{t('Boutique')}</Link>
              <Link href="/commandes">{t('Suivre ma commande')}</Link>
              <Link href="/connexion">{t('Créer un compte')}</Link>
            </div>
            <div className="stack">
              <Link href="/equipe">{t('Espace équipe')}</Link>
              <Link href="/credits">{t('Crédits photos')}</Link>
            </div>
            <InstallApp />
          </div>
        </footer>
      )}
      <nav className="nav" aria-label={t('Menu')}>
        {links.map(([h, n, I, c]) => (
          <Link
            key={h}
            href={h}
            aria-current={path === h || (h !== '/' && path.startsWith(h + '/')) ? 'page' : undefined}
          >
            <span style={{ position: 'relative', overflow: 'visible' }}>
              <I size={22} />
              {c ? (
                <i className="dot-n" style={{ top: -7, insetInlineEnd: -13, fontStyle: 'normal' }}>
                  {c}
                </i>
              ) : null}
            </span>
            <span>{n}</span>
          </Link>
        ))}
      </nav>
    </div>
  )
}
