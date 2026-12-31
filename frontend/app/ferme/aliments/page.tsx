'use client'
/** Alimentation : repas programmés, distributeurs automatiques et service à la main. */
import { Bot, Hand, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Bars, ChartCard } from '@/components/charts'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, Tag, useAction, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
export default function Feeding() {
  const { t, n, date } = useI18n(),
    write = useCanWrite(),
    toast = useToast(),
    { run, busy } = useAction(),
    { data, reload, error } = useApi<Row>('/farm/feeding', 10),
    { data: rooms } = useApi<Row[]>('/farm/rooms'),
    { data: stock } = useApi<Row[]>('/stock'),
    [open, setOpen] = useState<'plan' | 'serve' | null>(null),
    [room, setRoom] = useState('')
  const feeder = rooms?.find(r => String(r.id) === (room || String(rooms[0]?.id)))?.feeder
  const pick = (
    <div className="two">
      <Field name={t('Chambre')}>
        <select name="roomId" value={room || undefined} onChange={e => setRoom(e.target.value)}>
          {rooms?.map(r => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </select>
      </Field>
      <Field name={t('Aliment')}>
        <select name="itemId">
          {stock
            ?.filter(i => i.category === 'ALIMENT')
            .map(i => (
              <option key={i.id} value={i.id}>
                {t(i.name)} ({n(i.qty)} {i.unit})
              </option>
            ))}
        </select>
      </Field>
    </div>
  )
  return (
    <Shell title="Aliments">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="stack">
          {write && (
            <div className="row wrap">
              <button className="btn lime" onClick={() => setOpen('serve')}>
                <Hand size={18} />
                {t('Nourrir maintenant')}
              </button>
              <button className="btn" onClick={() => setOpen('plan')}>
                <Plus size={18} />
                {t('Programmer un repas')}
              </button>
            </div>
          )}
          <div className="cols stack">
            <Card title={t('Programme du jour')}>
              {data.plans.length ? (
                <ul className="list">
                  {data.plans.map((p: Row) => (
                    <li key={p.id} style={{ opacity: p.active ? 1 : 0.55 }}>
                      <b className="num" style={{ fontSize: 19, width: 58 }}>
                        {p.at_time}
                      </b>
                      <div className="grow">
                        <b>{p.room}</b>
                        <p className="small muted num">
                          {n(p.qty, 1)} {p.unit} · {t(p.item)}
                        </p>
                        <span className={'tag ' + (p.automatic ? 'info' : '')} style={{ marginTop: 4 }}>
                          {p.automatic ? <Bot size={14} /> : <Hand size={14} />}
                          {t(p.automatic ? 'Automatique' : 'À la main')}
                        </span>
                      </div>
                      {write && (
                        <>
                          <button
                            className="btn sm ghost"
                            disabled={busy}
                            onClick={() =>
                              run(async () => {
                                await api(`/farm/feeding/${p.id}/toggle`, 'POST')
                                await reload()
                              })
                            }
                          >
                            {t(p.active ? 'Couper' : 'Activer')}
                          </button>
                          <button
                            className="icon-btn flat"
                            aria-label={t('Supprimer')}
                            onClick={() =>
                              confirm(t('Supprimer ce repas ?')) &&
                              run(async () => {
                                await api(`/farm/feeding/${p.id}`, 'DELETE')
                                await reload()
                              })
                            }
                          >
                            <Trash2 size={18} />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>{t('Aucun repas programmé.')}</Empty>
              )}
            </Card>
            <div className="stack">
              <ChartCard
                title={t('Aliments servis')}
                side="kg"
                head={[t('Jour'), 'kg']}
                rows={data.days.map((d: Row) => [date(d.day, { weekday: 'long' }), n(d.qty, 1)])}
              >
                <Bars
                  data={data.days.map((d: Row) => ({ label: date(d.day, { weekday: 'short' }), value: +d.qty }))}
                  format={v => n(v)}
                  highlight={6}
                />
              </ChartCard>
              <Card title={t('Derniers repas')}>
                <ul className="list">
                  {data.runs.slice(0, 12).map((r: Row) => (
                    <li key={r.id}>
                      <div className="grow">
                        <b>{r.room}</b>
                        <p className="small muted num">
                          {n(r.qty, 1)} {r.unit} · {r.user_name ?? t('Automatique')} · {date(r.at)}
                        </p>
                      </div>
                      <Tag k={r.status} />
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
          {open === 'serve' && (
            <Sheet title={t('Nourrir maintenant')} onClose={() => setOpen(null)}>
              <Form
                tone="lime"
                submit={t(feeder ? 'Lancer le distributeur' : 'Enregistrer le repas')}
                onSave={async v => {
                  await api('/farm/feeding/serve', 'POST', v)
                  setOpen(null)
                  toast(feeder ? 'Distributeur lancé' : 'Repas enregistré')
                  await reload()
                }}
              >
                {pick}
                <Field name={t('Quantité') + ' (kg)'}>
                  <input name="qty" type="number" inputMode="decimal" step="0.1" min="0.1" required />
                </Field>
              </Form>
            </Sheet>
          )}
          {open === 'plan' && (
            <Sheet title={t('Programmer un repas')} onClose={() => setOpen(null)}>
              <Form
                submit={t('Programmer')}
                onSave={async v => {
                  await api('/farm/feeding', 'POST', { ...v, automatic: v.automatic === 'on' })
                  setOpen(null)
                  toast('Repas programmé')
                  await reload()
                }}
              >
                {pick}
                <div className="two">
                  <Field name={t('Heure')}>
                    <input name="at" type="time" required />
                  </Field>
                  <Field name={t('Quantité') + ' (kg)'}>
                    <input name="qty" type="number" inputMode="decimal" step="0.1" min="0.1" required />
                  </Field>
                </div>
                {feeder ? (
                  <label className="check">
                    <input type="checkbox" name="automatic" defaultChecked />
                    {t('Le distributeur sert tout seul, chaque jour')}
                  </label>
                ) : (
                  <p className="small muted">
                    {t('Cette chambre n’a pas de distributeur : le repas sera servi à la main.')}
                  </p>
                )}
              </Form>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
