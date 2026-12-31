'use client'
/** Parcelles de maïs, soja et mil : sol, santé, actions et carte satellite. */
import { Sprout } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { ChartCard, Dots, Radar } from '@/components/charts'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, Tabs, Tag, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
const MapView = dynamic(() => import('@/components/Map'), { ssr: false })
// Les six mesures du radar.
const AX: [string, string][] = [
  ['n', 'N'],
  ['p', 'P'],
  ['k', 'K'],
  ['ph', 'pH'],
  ['om', 'Mat. org.'],
  ['moisture', 'Humidité'],
]
export default function Crops() {
  const { t, n, date } = useI18n(),
    write = useCanWrite(),
    toast = useToast(),
    { data, reload, error } = useApi<Row[]>('/farm/parcels'),
    [sel, setSel] = useState<string>(''),
    [open, setOpen] = useState<'event' | 'soil' | null>(null),
    [kind, setKind] = useState('OBSERVATION')
  const p = data?.find(x => String(x.id) === sel) ?? data?.[0],
    { data: ev, reload: re2 } = useApi<Row[]>(p ? `/farm/parcels/${p.id}/events` : null),
    { data: stock } = useApi<Row[]>('/stock'),
    scores = (ev ?? []).filter(e => e.score !== null).reverse()
  const day = (v: any) => date(v, { day: 'numeric', month: 'short', year: 'numeric' })
  return (
    <Shell title="Cultures">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : !p ? (
        <Empty>{t('Aucune parcelle. L’administrateur peut en ajouter.')}</Empty>
      ) : (
        <div className="stack">
          <Tabs value={String(p.id)} onChange={setSel} items={data.map(x => [String(x.id), x.name])} />
          <div className="cols stack">
            <div className="stack">
              <Card>
                <div className="row">
                  <span className="bubble lime">
                    <Sprout size={22} />
                  </span>
                  <div className="grow">
                    <h2>{t(p.crop)}</h2>
                    <p className="muted num">
                      {n(p.area_ha, 1)} ha · {t('récolte prévue')} {day(p.harvest_on)}
                    </p>
                  </div>
                  <span className="tag ok">{t(label(p.stage))}</span>
                </div>
                {write && (
                  <div className="row wrap" style={{ marginTop: 16 }}>
                    <button className="btn lime" onClick={() => setOpen('event')}>
                      {t('Ajouter une action')}
                    </button>
                    <button className="btn ghost" onClick={() => setOpen('soil')}>
                      {t('Analyse de sol')}
                    </button>
                  </div>
                )}
              </Card>
              <div className="grid">
                <ChartCard
                  title={t('État du sol')}
                  side={t('sur 100')}
                  head={[t('Mesure'), t('Actuel')]}
                  rows={AX.map(([k, a]) => [t(a), n(p[k])])}
                >
                  <Radar axes={AX.map(([k, a]) => ({ name: t(a), value: +p[k] }))} />
                </ChartCard>
                <ChartCard
                  title={t('Santé de la culture')}
                  side={t('un point = un relevé')}
                  head={[t('Jour'), t('Score')]}
                  rows={scores.map(e => [day(e.at), n(e.score)])}
                >
                  {scores.length ? (
                    <>
                      <Dots
                        limit={60}
                        data={scores.map(e => ({
                          label: date(e.at, { day: 'numeric', month: 'short' }),
                          value: +e.score,
                        }))}
                        format={v => n(v)}
                      />
                      <div className="legend">
                        <span>
                          <i style={{ background: '#c8321f' }} />
                          {t('Sous 60 : à traiter')}
                        </span>
                        <span>
                          <i style={{ background: '#d98a1f' }} />
                          60–74
                        </span>
                        <span>
                          <i style={{ background: '#3f7a12' }} />
                          {t('75 et plus : bon')}
                        </span>
                      </div>
                    </>
                  ) : (
                    <Empty>{t('Aucun relevé.')}</Empty>
                  )}
                </ChartCard>
              </div>
            </div>
            <div className="stack">
              <MapView
                satellite
                height={260}
                pins={data
                  .filter(x => x.lat)
                  .map(x => ({
                    lat: x.lat,
                    lng: x.lng,
                    kind: 'field' as const,
                    title: `${x.name} · ${x.crop}`,
                    onClick: () => setSel(String(x.id)),
                  }))}
              />
              <Card title={t('Historique')}>
                <ul className="list">
                  {ev?.slice(0, 12).map(e => (
                    <li key={e.id}>
                      <div className="grow">
                        <b>
                          {t(label(e.kind))}
                          {e.score !== null && ` · ${e.score}/100`}
                          {e.qty !== null && ` · ${n(e.qty)} kg`}
                        </b>
                        <p className="small muted">
                          {e.note && e.note + ' · '}
                          {t(e.user_name)} · {date(e.at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
            </div>
          </div>
          {open === 'event' && (
            <Sheet title={p.name} onClose={() => setOpen(null)}>
              <Form
                tone="lime"
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api(`/farm/parcels/${p.id}/events`, 'POST', {
                    ...v,
                    score: v.score || null,
                    qty: v.qty || null,
                    itemId: v.itemId || null,
                  })
                  setOpen(null)
                  toast('Enregistré')
                  await Promise.all([reload(), re2()])
                }}
              >
                <Field name={t('Action')}>
                  <select name="kind" value={kind} onChange={e => setKind(e.target.value)}>
                    {['OBSERVATION', 'SEMIS', 'ENGRAIS', 'TRAITEMENT', 'IRRIGATION', 'DESHERBAGE', 'RECOLTE'].map(k => (
                      <option key={k} value={k}>
                        {t(label(k))}
                      </option>
                    ))}
                  </select>
                </Field>
                {kind === 'OBSERVATION' ? (
                  <Field name={t('Santé de la culture') + ' (0–100)'}>
                    <input name="score" type="number" inputMode="numeric" min={0} max={100} required />
                  </Field>
                ) : (
                  <Field name={t('Quantité') + ' (kg)'}>
                    <input
                      name="qty"
                      type="number"
                      inputMode="decimal"
                      step="0.1"
                      min="0"
                      required={kind === 'RECOLTE'}
                    />
                  </Field>
                )}
                {kind === 'RECOLTE' && (
                  <Field name={t('Stock')}>
                    <select name="itemId">
                      {stock
                        ?.filter(i => i.category === 'RECOLTE')
                        .map(i => (
                          <option key={i.id} value={i.id}>
                            {t(i.name)}
                          </option>
                        ))}
                    </select>
                  </Field>
                )}
                <Field name={t('Note')}>
                  <textarea name="note" maxLength={300} />
                </Field>
              </Form>
            </Sheet>
          )}
          {open === 'soil' && (
            <Sheet title={t('Analyse de sol')} onClose={() => setOpen(null)}>
              <p className="small muted">{t('Notez chaque mesure de 0 à 100, 75 étant l’idéal.')}</p>
              <Form
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api(`/farm/parcels/${p.id}/soil`, 'PUT', v)
                  setOpen(null)
                  toast('Enregistré')
                  await reload()
                }}
              >
                <div className="two">
                  {AX.map(([k, a]) => (
                    <Field key={k} name={t(a)}>
                      <input
                        name={k}
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={100}
                        required
                        defaultValue={p[k]}
                      />
                    </Field>
                  ))}
                </div>
                <Field name={t('Stade')}>
                  <select name="stage" defaultValue={p.stage}>
                    {['PREPARATION', 'SEMIS', 'CROISSANCE', 'FLORAISON', 'MATURITE', 'RECOLTE'].map(k => (
                      <option key={k} value={k}>
                        {t(label(k))}
                      </option>
                    ))}
                  </select>
                </Field>
              </Form>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
