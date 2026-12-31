'use client'
/** Inventaire, entrées et sorties de stock. */
import { ArrowDownLeft, ArrowUpRight, Plus } from 'lucide-react'
import { useState } from 'react'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, Tabs, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
const CATS = ['OEUF', 'ALIMENT', 'RECOLTE', 'SANTE', 'INTRANT', 'MATERIEL']
export default function Stock() {
  const { t, n, date } = useI18n(),
    write = useCanWrite(),
    toast = useToast(),
    { data, reload, error } = useApi<Row[]>('/stock', 30),
    { data: moves, reload: re2 } = useApi<Row[]>('/stock/movements', 30),
    [tab, setTab] = useState<'items' | 'moves'>('items'),
    [open, setOpen] = useState<{ d: string; item?: Row } | 'new' | null>(null)
  // Ferme la fenêtre, confirme et recharge les deux listes.
  const done = async (m: string) => {
    setOpen(null)
    toast(m)
    await Promise.all([reload(), re2()])
  }
  return (
    <Shell title="Stock">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="stack">
          {write && (
            <div className="row wrap">
              <button className="btn lime" onClick={() => setOpen({ d: 'IN' })}>
                <ArrowDownLeft size={18} />
                {t('Entrée')}
              </button>
              <button className="btn" onClick={() => setOpen({ d: 'OUT' })}>
                <ArrowUpRight size={18} />
                {t('Sortie')}
              </button>
              <button className="btn ghost" onClick={() => setOpen('new')}>
                <Plus size={18} />
                {t('Nouvel article')}
              </button>
            </div>
          )}
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              ['items', t('Inventaire')],
              ['moves', t('Entrées et sorties')],
            ]}
          />
          {tab === 'items' ? (
            <div className="grid">
              {CATS.filter(c => data.some(i => i.category === c)).map(c => (
                <Card key={c} title={t(label(c))}>
                  <ul className="list num">
                    {data
                      .filter(i => i.category === c)
                      .map(i => (
                        <li key={i.id}>
                          <div className="grow">
                            <b>{t(i.name)}</b>
                            <p className="small muted">
                              {t('minimum')} {n(i.min_qty)}
                            </p>
                          </div>
                          {i.low && <span className="tag bad">{t('Bas')}</span>}
                          <b>
                            {n(i.qty, 1)} <span className="muted small">{t(i.unit)}</span>
                          </b>
                        </li>
                      ))}
                  </ul>
                </Card>
              ))}
              {!data.length && <Empty>{t('Aucun article. Ajoutez le premier.')}</Empty>}
            </div>
          ) : (
            <Card>
              {moves?.length ? (
                <ul className="list">
                  {moves.map(m => (
                    <li key={m.id}>
                      <span className={'bubble ' + (m.direction === 'IN' ? '' : 'warn')}>
                        {m.direction === 'IN' ? (
                          <ArrowDownLeft size={20} aria-label={t('Entrée')} />
                        ) : (
                          <ArrowUpRight size={20} aria-label={t('Sortie')} />
                        )}
                      </span>
                      <div className="grow">
                        <b>{t(m.item)}</b>
                        <p className="small muted">
                          {t(m.reason)}
                          {m.ref && ` · ${m.ref}`} · {t(m.user_name)} · {date(m.at)}
                        </p>
                      </div>
                      <div className="right num">
                        <b>
                          {m.direction === 'IN' ? '+' : '−'}
                          {n(m.qty, 1)}
                        </b>
                        <p className="small muted">
                          {t('reste')} {n(m.balance, 1)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>{t('Aucun mouvement.')}</Empty>
              )}
            </Card>
          )}
          {open && open !== 'new' && (
            <Sheet title={t(open.d === 'IN' ? 'Entrée de stock' : 'Sortie de stock')} onClose={() => setOpen(null)}>
              <Form
                tone="lime"
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api('/stock/movements', 'POST', { ...v, direction: open.d })
                  await done('Stock mis à jour')
                }}
              >
                <Field name={t('Article')}>
                  <select name="itemId">
                    {data.map(i => (
                      <option key={i.id} value={i.id}>
                        {t(i.name)} ({n(i.qty, 1)} {t(i.unit)})
                      </option>
                    ))}
                  </select>
                </Field>
                <Field name={t('Quantité')}>
                  <input name="qty" type="number" inputMode="decimal" step="0.01" min="0.01" required />
                </Field>
                <Field name={t('Motif')}>
                  <input
                    name="reason"
                    required
                    maxLength={120}
                    placeholder={t(open.d === 'IN' ? 'Livraison du fournisseur' : 'Perte, don, usage')}
                  />
                </Field>
              </Form>
            </Sheet>
          )}
          {open === 'new' && (
            <Sheet title={t('Nouvel article')} onClose={() => setOpen(null)}>
              <Form
                submit={t('Ajouter')}
                onSave={async v => {
                  await api('/stock', 'POST', v)
                  await done('Article ajouté')
                }}
              >
                <Field name={t('Nom')}>
                  <input name="name" required maxLength={80} />
                </Field>
                <div className="two">
                  <Field name={t('Catégorie')}>
                    <select name="category">
                      {CATS.map(c => (
                        <option key={c} value={c}>
                          {t(label(c))}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field name={t('Unité')}>
                    <input name="unit" required maxLength={20} defaultValue="kg" />
                  </Field>
                </div>
                <div className="two">
                  <Field name={t('Alerte sous')}>
                    <input name="minQty" type="number" min={0} defaultValue={0} required />
                  </Field>
                  <Field name={t('Prix unitaire')}>
                    <input name="unitCost" type="number" min={0} defaultValue={0} required />
                  </Field>
                </div>
              </Form>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
