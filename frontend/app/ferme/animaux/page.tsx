'use client'
/** Lots d'animaux : effectifs, déclarations (morts, malades…) et ramassage des œufs. */
import { Egg, Plus } from 'lucide-react'
import { useState } from 'react'
import Shell, { useCanWrite } from '@/components/Shell'
import { SpeciesIcon } from '@/components/Species'
import { Card, Empty, Field, Form, Loading, Sheet, Tabs, Tag, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
export default function Animals() {
  const { t, n, date } = useI18n(),
    write = useCanWrite(),
    toast = useToast(),
    [tab, setTab] = useState<'lots' | 'events'>('lots'),
    [open, setOpen] = useState<Row | 'lot' | 'eggs' | null>(null)
  const { data, reload, error } = useApi<Row[]>('/farm/batches', 30),
    { data: events, reload: re2 } = useApi<Row[]>('/farm/events'),
    { data: species } = useApi<Row[]>('/farm/species'),
    { data: rooms } = useApi<Row[]>('/farm/rooms'),
    { data: stock } = useApi<Row[]>('/stock')
  // Ferme la fenêtre, confirme et recharge les deux listes.
  const done = async (m: string) => {
      setOpen(null)
      toast(m)
      await Promise.all([reload(), re2()])
    },
    roomOpts = rooms?.map(r => (
      <option key={r.id} value={r.id}>
        {r.name}
      </option>
    ))
  return (
    <Shell title="Animaux">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="stack">
          {write && (
            <div className="row wrap">
              <button className="btn lime" onClick={() => setOpen('eggs')}>
                <Egg size={18} />
                {t('Ramassage d’œufs')}
              </button>
              <button className="btn" onClick={() => setOpen('lot')}>
                <Plus size={18} />
                {t('Nouveau lot')}
              </button>
            </div>
          )}
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              ['lots', t('Lots')],
              ['events', t('Historique')],
            ]}
          />
          {tab === 'lots' ? (
            <div className="grid">
              {data.map(b => (
                <Card key={b.id}>
                  <div className="row">
                    <span className="bubble">
                      <SpeciesIcon k={b.icon} />
                    </span>
                    <div className="grow">
                      <h3>{t(b.species)}</h3>
                      <p className="small muted clip">
                        {b.code} · {b.room ?? '–'}
                      </p>
                    </div>
                    <b className="num" style={{ fontSize: 26 }}>
                      {n(b.count)}
                    </b>
                  </div>
                  <div className="row wrap tight" style={{ marginBlock: 14 }}>
                    <span className={'tag ' + (b.sick ? 'warn' : 'ok')}>
                      {t('Malades')} : {n(b.sick)}
                    </span>
                    <span className="tag">
                      {t('Morts')} : {n(b.deaths)}
                    </span>
                    <span className="tag">
                      {t('Arrivé')} {date(b.arrived_on, { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  </div>
                  {write && (
                    <button className="btn ghost full" onClick={() => setOpen(b)}>
                      {t('Déclarer')}
                    </button>
                  )}
                </Card>
              ))}
              {!data.length && <Empty>{t('Aucun lot. Ajoutez le premier.')}</Empty>}
            </div>
          ) : (
            <Card>
              <ul className="list">
                {events?.map(e => (
                  <li key={e.id}>
                    <Tag k={e.kind} />
                    <div className="grow">
                      <b className="num">{n(e.qty)}</b> · {t(e.species)} <span className="muted small">{e.code}</span>
                      <p className="small muted">
                        {e.note && e.note + ' · '}
                        {t(e.user_name)} · {date(e.at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {open === 'eggs' && (
            <Sheet title={t('Ramassage d’œufs')} onClose={() => setOpen(null)}>
              <Form
                tone="lime"
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api('/farm/eggs', 'POST', v)
                  await done('Œufs ajoutés au stock')
                }}
              >
                <div className="two">
                  <Field name={t('Chambre')}>
                    <select name="roomId">{roomOpts}</select>
                  </Field>
                  <Field name={t('Stock')}>
                    <select name="itemId">
                      {stock
                        ?.filter(i => i.category === 'OEUF')
                        .map(i => (
                          <option key={i.id} value={i.id}>
                            {t(i.name)}
                          </option>
                        ))}
                    </select>
                  </Field>
                </div>
                <div className="two">
                  <Field name={t('Bons')}>
                    <input name="good" type="number" inputMode="numeric" min={0} required />
                  </Field>
                  <Field name={t('Cassés')}>
                    <input name="broken" type="number" inputMode="numeric" min={0} defaultValue={0} required />
                  </Field>
                </div>
              </Form>
            </Sheet>
          )}
          {open === 'lot' && (
            <Sheet title={t('Nouveau lot')} onClose={() => setOpen(null)}>
              <Form
                submit={t('Ajouter')}
                onSave={async v => {
                  await api('/farm/batches', 'POST', v)
                  await done('Lot ajouté')
                }}
              >
                <div className="two">
                  <Field name={t('Espèce')}>
                    <select name="speciesId">
                      {species?.map(s => (
                        <option key={s.id} value={s.id}>
                          {t(s.name)}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field name={t('Chambre')}>
                    <select name="roomId">{roomOpts}</select>
                  </Field>
                </div>
                <div className="two">
                  <Field name={t('Code du lot')}>
                    <input name="code" required maxLength={40} />
                  </Field>
                  <Field name={t('Nombre')}>
                    <input name="count" type="number" inputMode="numeric" min={1} required />
                  </Field>
                </div>
                <div className="two">
                  <Field name={t('Arrivé le')}>
                    <input name="arrivedOn" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} />
                  </Field>
                  <Field name={t('Prix par sujet')}>
                    <input name="unitCost" type="number" inputMode="numeric" min={0} defaultValue={0} />
                  </Field>
                </div>
                <Field name={t('Provenance')}>
                  <input name="source" maxLength={120} />
                </Field>
              </Form>
            </Sheet>
          )}
          {open && typeof open === 'object' && (
            <Sheet title={`${t('Déclarer')} · ${open.code}`} onClose={() => setOpen(null)}>
              <p className="muted num">
                {t('Nombre')} : {n(open.count)} · {t('Malades')} : {n(open.sick)}
              </p>
              <Form
                tone="lime"
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api(`/farm/batches/${open.id}/events`, 'POST', v)
                  await done('Déclaration enregistrée')
                }}
              >
                <div className="grid" style={{ ['--min' as string]: '130px' }}>
                  {['MORT', 'MALADE', 'GUERI', 'NAISSANCE', 'ARRIVEE', 'SORTIE', 'VACCIN'].map((k, i) => (
                    <label key={k} className="choice">
                      <input type="radio" name="kind" value={k} defaultChecked={!i} />
                      {t(label(k))}
                    </label>
                  ))}
                </div>
                <Field name={t('Nombre')} hint={t('Un mort est retiré d’abord des malades déclarés.')}>
                  <input name="qty" type="number" inputMode="numeric" min={1} required />
                </Field>
                <Field name={t('Note')}>
                  <textarea name="note" maxLength={300} />
                </Field>
              </Form>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
