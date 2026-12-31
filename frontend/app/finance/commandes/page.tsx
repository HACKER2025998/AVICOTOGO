'use client'
/** Commandes en ligne vues par la comptabilité : valider un paiement, lancer la livraison, rembourser. */
import { Phone } from 'lucide-react'
import { useState } from 'react'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Loading, Tabs, Tag, useAction } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
export default function Orders() {
  const { t, money, n, date } = useI18n(),
    write = useCanWrite(),
    { data, reload, error } = useApi<Row[]>('/finance/orders', 15),
    { busy, run } = useAction(),
    [tab, setTab] = useState<'todo' | 'road' | 'done'>('todo')
  // Répartition des commandes dans les trois onglets.
  const G = {
      todo: (o: Row) => o.status === 'NOUVELLE' || o.payment_status === 'REMBOURSER',
      road: (o: Row) => ['PRETE', 'PRISE', 'EN_ROUTE'].includes(o.status),
      done: (o: Row) => ['LIVREE', 'ANNULEE'].includes(o.status) && o.payment_status !== 'REMBOURSER',
    },
    act = (o: Row, a: string, ok: string, ask?: string) =>
      (!ask || confirm(t(ask))) &&
      run(async () => {
        try {
          await api(`/finance/orders/${o.id}/${a}`, 'POST')
        } finally {
          await reload()
        }
      }, ok),
    list = data?.filter(G[tab])
  return (
    <Shell title="Commandes">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="stack">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              ['todo', `${t('À traiter')} (${data.filter(G.todo).length})`],
              ['road', `${t('En route')} (${data.filter(G.road).length})`],
              ['done', t('Terminées')],
            ]}
          />
          <div className="grid">
            {list!.map(o => (
              <Card key={o.id} title={o.code} side={<Tag k={o.status} />}>
                <div className="stack">
                  <div>
                    <b>{o.name}</b>
                    <p className="muted small">
                      {o.address} · {n(o.distance_km, 1)} km
                    </p>
                    {o.note && <p className="small">{o.note}</p>}
                  </div>
                  <p>{o.summary}</p>
                  <div className="row wrap between">
                    <b className="num" style={{ fontSize: 20 }}>
                      {money(o.total)}
                    </b>
                    <span className="row wrap tight">
                      <span className="tag">{t(label(o.payment_method))}</span>
                      {o.payment_method !== 'LIVRAISON' || o.payment_status !== 'ATTENTE' ? (
                        <Tag k={o.payment_status} />
                      ) : null}
                    </span>
                  </div>
                  {o.payment_ref && (
                    <p className="small">
                      {t('Référence de l’opération')} : <b>{o.payment_ref}</b>
                    </p>
                  )}
                  <p className="small muted">
                    {date(o.created_at)}
                    {o.driver && ` · ${t('Livreur')} : ${o.driver}`}
                  </p>
                  {write && (
                    <div className="row wrap">
                      <a className="btn sm ghost" href={`tel:${o.phone}`}>
                        <Phone size={16} />
                        {t('Appeler')}
                      </a>
                      {o.status === 'NOUVELLE' && o.payment_method !== 'LIVRAISON' && o.payment_status !== 'PAYE' && (
                        <button
                          className="btn sm lime"
                          disabled={busy}
                          onClick={() => act(o, 'paid', 'Paiement validé', 'Avez-vous bien reçu cet argent ?')}
                        >
                          {t('Paiement reçu')}
                        </button>
                      )}
                      {o.status === 'NOUVELLE' && (o.payment_method === 'LIVRAISON' || o.payment_status === 'PAYE') && (
                        <button
                          className="btn sm lime"
                          disabled={busy}
                          onClick={() => act(o, 'ready', 'Les livreurs voient la commande')}
                        >
                          {t('Prête à livrer')}
                        </button>
                      )}
                      {o.payment_status === 'REMBOURSER' && (
                        <button
                          className="btn sm lime"
                          disabled={busy}
                          onClick={() => act(o, 'refunded', 'Remboursement noté', 'Avez-vous bien rendu cet argent ?')}
                        >
                          {t('Client remboursé')}
                        </button>
                      )}
                      {!['LIVREE', 'ANNULEE'].includes(o.status) && (
                        <button
                          className="btn sm red"
                          disabled={busy}
                          onClick={() => act(o, 'cancel', 'Commande annulée', 'Annuler cette commande ?')}
                        >
                          {t('Annuler')}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
          {!list!.length && <Empty>{t('Rien ici pour le moment.')}</Empty>}
        </div>
      )}
    </Shell>
  )
}
