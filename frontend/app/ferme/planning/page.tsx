'use client'
/** Planning de la semaine : jours, tâches, avancement et charge de travail. */
import { Check, ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Bars, C, ChartCard, Ring } from '@/components/charts'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, useAction, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
// Date locale au format AAAA-MM-JJ (toISOString donnerait la date de Londres).
const iso = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`,
  add = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n)
const KINDS = ['ALIMENTATION', 'SOIN', 'NETTOYAGE', 'CULTURE', 'RECOLTE', 'AUTRE'],
  COL: Record<string, string> = { ALIMENTATION: C[0], SOIN: C[1], CULTURE: C[2], NETTOYAGE: C[3] }
export default function Planning() {
  const { t, n, date } = useI18n(),
    write = useCanWrite(),
    toast = useToast(),
    { run } = useAction(),
    today = new Date(),
    [mon, setMon] = useState(() => add(today, -((today.getDay() + 6) % 7))),
    [day, setDay] = useState(iso(today)),
    [open, setOpen] = useState(false)
  const days = Array.from({ length: 7 }, (_, i) => iso(add(mon, i))),
    { data, reload, error } = useApi<Row[]>(`/farm/tasks?from=${days[0]}&to=${days[6]}`),
    { data: rooms } = useApi<Row[]>('/farm/rooms'),
    { data: parcels } = useApi<Row[]>('/farm/parcels'),
    { data: team } = useApi<Row[]>('/farm/team')
  // Semaine suivante ou précédente.
  const move = (k: number) => {
      const m = add(mon, k * 7)
      setMon(m)
      setDay(iso(m))
    },
    hours = days.map(d => (data ?? []).filter(x => x.due_on === d).reduce((s, x) => s + +x.hours, 0)),
    mix = KINDS.map(k => ({ k, n: (data ?? []).filter(x => x.kind === k).length })).filter(x => x.n),
    list = data?.filter(x => x.due_on === day)
  return (
    <Shell
      title="Planning"
      side={
        write && (
          <button className="icon-btn" onClick={() => setOpen(true)} aria-label={t('Nouvelle tâche')}>
            <Plus size={21} />
          </button>
        )
      }
    >
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : (
        <div className="stack">
          <Card>
            <div className="row between" style={{ marginBottom: 8 }}>
              <button className="icon-btn flat" onClick={() => move(-1)} aria-label={t('Semaine précédente')}>
                <ChevronLeft className="flip" />
              </button>
              <b>{date(days[3], { month: 'long', year: 'numeric' })}</b>
              <button className="icon-btn flat" onClick={() => move(1)} aria-label={t('Semaine suivante')}>
                <ChevronRight className="flip" />
              </button>
            </div>
            <div className="days">
              {days.map(d => (
                <button key={d} aria-pressed={d === day} onClick={() => setDay(d)}>
                  {date(d, { weekday: 'short' })}
                  <b className="num">{date(d, { day: 'numeric' })}</b>
                  <i style={{ visibility: data?.some(x => x.due_on === d) ? 'visible' : 'hidden' }} />
                </button>
              ))}
            </div>
          </Card>
          {!data ? (
            <Loading />
          ) : (
            <div className="cols stack">
              <Card
                title={date(day, { weekday: 'long', day: 'numeric', month: 'long' })}
                side={
                  <span className="tag">
                    {list!.length} {t('tâches')}
                  </span>
                }
              >
                {list!.length ? (
                  <ul className="list">
                    {list!.map(x => (
                      <li key={x.id}>
                        <div className="grow" style={{ opacity: x.done_at ? 0.6 : 1 }}>
                          <b>{t(x.title)}</b>
                          <p className="small muted num">
                            {[x.due_time, x.room ?? x.parcel, x.assignee, n(x.hours, 1) + ' h']
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        {write && (
                          <button
                            className="icon-btn flat"
                            aria-label={t('Supprimer')}
                            onClick={() =>
                              confirm(t('Supprimer cette tâche ?')) &&
                              run(async () => {
                                await api('/farm/tasks/' + x.id, 'DELETE')
                                await reload()
                              })
                            }
                          >
                            <Trash2 size={17} />
                          </button>
                        )}
                        <button
                          className="icon-btn"
                          disabled={!write}
                          aria-pressed={!!x.done_at}
                          aria-label={t('Fait')}
                          style={
                            x.done_at
                              ? { background: 'var(--leaf)', color: '#fff' }
                              : { boxShadow: 'inset 0 0 0 2px var(--line)' }
                          }
                          onClick={() =>
                            run(async () => {
                              await api(`/farm/tasks/${x.id}/toggle`, 'POST')
                              await reload()
                            })
                          }
                        >
                          {x.done_at && <Check size={20} />}
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>{t('Rien de prévu ce jour.')}</Empty>
                )}
              </Card>
              <div className="stack">
                <Card title={t('Cette semaine')}>
                  <div className="row" style={{ gap: 18 }}>
                    <Ring done={data.filter(x => x.done_at).length} total={data.length} label={t('tâches faites')} />
                    <ul className="grow stack tight small">
                      {mix.map(x => (
                        <li key={x.k} className="row between">
                          <span>
                            <i
                              style={{
                                display: 'inline-block',
                                width: 9,
                                height: 9,
                                borderRadius: 9,
                                background: COL[x.k] ?? '#8b9680',
                                marginInlineEnd: 8,
                              }}
                            />
                            {t(label(x.k))}
                          </span>
                          <b className="num">{x.n}</b>
                        </li>
                      ))}
                    </ul>
                  </div>
                  {mix.length > 0 && (
                    <div className="mix" style={{ marginTop: 14 }}>
                      {mix.map(x => (
                        <i key={x.k} style={{ flex: x.n, background: COL[x.k] ?? '#8b9680' }} />
                      ))}
                    </div>
                  )}
                </Card>
                <ChartCard
                  title={t('Charge de travail')}
                  side={t('heures')}
                  head={[t('Jour'), 'h']}
                  rows={days.map((d, i) => [date(d, { weekday: 'long' }), n(hours[i], 1)])}
                >
                  <Bars
                    data={days.map((d, i) => ({ label: date(d, { weekday: 'short' }), value: hours[i] }))}
                    format={v => n(v, 1) + ' h'}
                    highlight={days.includes(day) ? days.indexOf(day) : undefined}
                  />
                </ChartCard>
              </div>
            </div>
          )}
          {open && (
            <Sheet title={t('Nouvelle tâche')} onClose={() => setOpen(false)}>
              <Form
                submit={t('Ajouter')}
                onSave={async v => {
                  const [p, id] = (v.place || ':').split(':')
                  await api('/farm/tasks', 'POST', {
                    title: v.title,
                    kind: v.kind,
                    dueOn: v.dueOn,
                    dueTime: v.dueTime || null,
                    hours: v.hours,
                    assigneeId: v.assigneeId || null,
                    roomId: p === 'r' ? id : null,
                    parcelId: p === 'p' ? id : null,
                  })
                  setOpen(false)
                  toast('Tâche ajoutée')
                  await reload()
                }}
              >
                <Field name={t('Tâche')}>
                  <input name="title" required maxLength={120} />
                </Field>
                <div className="two">
                  <Field name={t('Type')}>
                    <select name="kind">
                      {KINDS.map(k => (
                        <option key={k} value={k}>
                          {t(label(k))}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field name={t('Lieu')}>
                    <select name="place">
                      <option value="">–</option>
                      {rooms?.map(r => (
                        <option key={'r' + r.id} value={'r:' + r.id}>
                          {r.name}
                        </option>
                      ))}
                      {parcels?.map(r => (
                        <option key={'p' + r.id} value={'p:' + r.id}>
                          {r.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </div>
                <div className="two">
                  <Field name={t('Jour')}>
                    <input name="dueOn" type="date" required defaultValue={day} />
                  </Field>
                  <Field name={t('Heure')}>
                    <input name="dueTime" type="time" />
                  </Field>
                </div>
                <div className="two">
                  <Field name={t('Durée en heures')}>
                    <input
                      name="hours"
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      min="0.5"
                      max="24"
                      defaultValue="1"
                      required
                    />
                  </Field>
                  <Field name={t('Pour qui')}>
                    <select name="assigneeId">
                      <option value="">–</option>
                      {team?.map(u => (
                        <option key={u.id} value={u.id}>
                          {u.name}
                        </option>
                      ))}
                    </select>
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
