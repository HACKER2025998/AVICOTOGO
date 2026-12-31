'use client'
/** Historique des commandes du client. */
import { ChevronRight, Package } from 'lucide-react'
import Link from 'next/link'
import { useSession } from '@/components/Session'
import Site from '@/components/Site'
import { Empty, Loading, Tag } from '@/components/ui'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
export default function Orders() {
  const { t, money, date } = useI18n(),
    { me } = useSession(),
    { data, error } = useApi<Row[]>(me ? '/orders' : null, 20)
  return (
    <Site>
      <div className="stack" style={{ paddingBlock: 18, maxWidth: 780, margin: 'auto' }}>
        <h1>{t('Mes commandes')}</h1>
        {me === null ? (
          <Empty icon={<Package size={34} />}>
            <p>{t('Connectez-vous pour voir vos commandes.')}</p>
            <p style={{ marginTop: 14 }}>
              <Link className="btn" href="/connexion?retour=/commandes">
                {t('Connexion')}
              </Link>
            </p>
          </Empty>
        ) : error ? (
          <Empty>{t(error.message)}</Empty>
        ) : !data ? (
          <Loading />
        ) : !data.length ? (
          <Empty icon={<Package size={34} />}>
            <p>{t('Aucune commande pour le moment.')}</p>
            <p style={{ marginTop: 14 }}>
              <Link className="btn lime" href="/boutique">
                {t('Voir la boutique')}
              </Link>
            </p>
          </Empty>
        ) : (
          data.map(o => (
            <Link key={o.id} href={'/commandes/' + o.id} className="card row">
              <div className="grow stack tight">
                <div className="row wrap tight">
                  <b>{o.code}</b>
                  <Tag k={o.status} />
                </div>
                <div className="clip">{o.summary}</div>
                <div className="small muted num">
                  {date(o.created_at)} · {money(o.total)}
                </div>
              </div>
              <ChevronRight size={20} className="flip" />
            </Link>
          ))
        )}
      </div>
    </Site>
  )
}
