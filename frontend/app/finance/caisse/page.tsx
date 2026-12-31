'use client'
/** Caisse : on touche les produits, on encaisse, le reçu s'imprime. */
import { ReceiptText } from 'lucide-react'
import { useState } from 'react'
import { Qty } from '@/components/Products'
import Receipt from '@/components/Receipt'
import Shell from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, Tabs, useAction } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
export default function Till() {
  const { t, money, n, date } = useI18n(),
    { data, reload, error } = useApi<Row[]>('/finance/products', 30),
    { data: sales, reload: re2 } = useApi<Row[]>('/finance/sales'),
    { run } = useAction(),
    [tab, setTab] = useState<'sell' | 'sales'>('sell'),
    [cart, setCart] = useState<Record<number, number>>({}),
    [given, setGiven] = useState(''),
    [method, setMethod] = useState('ESPECES'),
    [bill, setBill] = useState<Row | null>(null)
  // Quantité à zéro : le produit sort de la vente.
  const set = (id: number, q: number) =>
      setCart(c => {
        const x = { ...c, [id]: q }
        if (q <= 0) delete x[id]
        return x
      }),
    lines = Object.entries(cart).flatMap(([id, qty]) => {
      const p = data?.find(x => x.id === +id)
      return p ? [{ p, qty }] : []
    }),
    total = lines.reduce((s, l) => s + l.qty * l.p.price, 0),
    back = +given - total
  return (
    <Shell title="Caisse">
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
              ['sell', t('Vendre')],
              ['sales', t('Reçus')],
            ]}
          />
          {tab === 'sell' ? (
            <div className="pos">
              {lines.length > 0 && (
                <button
                  className="btn lime pos-go"
                  onClick={() => document.getElementById('vente')?.scrollIntoView({ behavior: 'smooth' })}
                >
                  {t('Voir la vente')} · {money(total)}
                </button>
              )}
              <div className="pos-items">
                {data.map(p => (
                  <button
                    key={p.id}
                    className={cart[p.id] ? 'on' : ''}
                    disabled={p.available < 1}
                    onClick={() => set(p.id, Math.min(p.available, (cart[p.id] ?? 0) + 1))}
                  >
                    <b>{t(p.name)}</b>
                    <span className="small muted num">
                      {t('reste')} {n(p.available)}
                    </span>
                    <span className="strong num">{money(p.price)}</span>
                  </button>
                ))}
              </div>
              <div id="vente" style={{ scrollMarginTop: 14 }}>
                <Card
                  title={t('Vente en cours')}
                  side={
                    lines.length > 0 && (
                      <button className="btn sm ghost" onClick={() => setCart({})}>
                        {t('Vider')}
                      </button>
                    )
                  }
                >
                  {!lines.length ? (
                    <Empty icon={<ReceiptText size={32} />}>{t('Touchez un produit pour l’ajouter.')}</Empty>
                  ) : (
                    <div className="stack">
                      <ul className="list">
                        {lines.map(({ p, qty }) => (
                          <li key={p.id}>
                            <div className="grow">
                              <b>{t(p.name)}</b>
                              <p className="small muted num">{money(qty * p.price)}</p>
                            </div>
                            <Qty value={qty} max={p.available} onChange={q => set(p.id, q)} />
                          </li>
                        ))}
                      </ul>
                      <p className="row between">
                        <span>{t('Total')}</span>
                        <b className="num" style={{ fontSize: 28 }}>
                          {money(total)}
                        </b>
                      </p>
                      <Form
                        tone="lime"
                        submit={t('Encaisser')}
                        onSave={async v => {
                          const s = await api('/finance/sales', 'POST', {
                            customer: v.customer || null,
                            method,
                            given: method === 'ESPECES' && given ? +given : null,
                            lines: lines.map(l => ({ productId: l.p.id, qty: l.qty })),
                          })
                          setBill(s)
                          setCart({})
                          setGiven('')
                          await Promise.all([reload(), re2()])
                        }}
                      >
                        <Field name={t('Paiement')}>
                          <select value={method} onChange={e => setMethod(e.target.value)}>
                            {['ESPECES', 'MOBILE', 'VIREMENT'].map(k => (
                              <option key={k} value={k}>
                                {t(label(k))}
                              </option>
                            ))}
                          </select>
                        </Field>
                        {method === 'ESPECES' && (
                          <Field name={t('Reçu du client')}>
                            <input
                              type="number"
                              inputMode="numeric"
                              min={0}
                              value={given}
                              onChange={e => setGiven(e.target.value)}
                            />
                          </Field>
                        )}
                        {method === 'ESPECES' && given !== '' && (
                          <p
                            className={'tag ' + (back < 0 ? 'bad' : 'ok')}
                            style={{ justifySelf: 'start', fontSize: 16 }}
                          >
                            {t(back < 0 ? 'Il manque' : 'À rendre')} : {money(Math.abs(back))}
                          </p>
                        )}
                        <Field name={t('Nom du client (facultatif)')}>
                          <input name="customer" maxLength={80} />
                        </Field>
                      </Form>
                    </div>
                  )}
                </Card>
              </div>
            </div>
          ) : (
            <Card>
              {sales?.length ? (
                <ul className="list">
                  {sales.map(s => (
                    <li key={s.id}>
                      <div className="grow">
                        <b>{s.receipt_no}</b>
                        <p className="small muted">{s.summary}</p>
                        <p className="small muted">
                          {s.user_name} · {date(s.at)}
                        </p>
                      </div>
                      <b className="num">{money(s.total)}</b>
                      <button
                        className="btn sm ghost"
                        onClick={() => run(async () => setBill(await api('/finance/sales/' + s.id)))}
                      >
                        {t('Reçu')}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>{t('Aucune vente.')}</Empty>
              )}
            </Card>
          )}
          {bill && (
            <Sheet title={t('Reçu')} onClose={() => setBill(null)}>
              <Receipt s={bill} />
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
