'use client'
/** Auteurs et licences des photos et vidéos. */
import Site from '@/components/Site'
import { useI18n } from '@/lib/i18n'
import { CREDITS } from '@/lib/credits'
export default function Credits() {
  const { t } = useI18n()
  return (
    <Site>
      <div className="stack" style={{ paddingBlock: 18, maxWidth: 780, margin: 'auto' }}>
        <h1>{t('Crédits photos')}</h1>
        <ul className="list card">
          {CREDITS.map(c => (
            <li key={c[0]}>
              <div className="grow">
                <b>{c[0]}</b>
                <p className="small muted">
                  {c[1]} · {c[2]}
                </p>
              </div>
              <a className="btn sm ghost" href={c[3]} target="_blank" rel="noreferrer">
                {t('Voir')}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </Site>
  )
}
