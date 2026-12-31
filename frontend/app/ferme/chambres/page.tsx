'use client'
/** Capteurs de chaque chambre, avec les courbes sur 24 heures ou 7 jours. */
import { Droplets, Thermometer, Wind } from 'lucide-react'
import { useState } from 'react'
import { C, ChartCard, Lines } from '@/components/charts'
import Shell from '@/components/Shell'
import { Empty, Loading, Sheet, Tabs } from '@/components/ui'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
export default function Rooms() {
  const { t, n } = useI18n(),
    { data, error } = useApi<Row[]>('/farm/rooms', 15),
    [open, setOpen] = useState<Row | null>(null)
  return (
    <Shell title="Chambres">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="grid">
          {data.map(r => {
            const bad = r.temp !== null && (+r.temp > +r.temp_max || +r.temp < +r.temp_min)
            return (
              <button key={r.id} className="card" style={{ textAlign: 'start' }} onClick={() => setOpen(r)}>
                <div className="row between">
                  <h3>{r.name}</h3>
                  {r.temp === null ? (
                    <span className="tag">{t('Sans capteur')}</span>
                  ) : !r.live ? (
                    <span className="tag warn">{t('Capteur muet')}</span>
                  ) : (
                    <span className={'tag ' + (bad ? 'bad' : 'ok')}>{t(bad ? 'Hors limites' : 'Normal')}</span>
                  )}
                </div>
                <p className="num" style={{ fontSize: 40, fontWeight: 500, letterSpacing: '-.04em', marginBlock: 6 }}>
                  {r.temp === null ? '–' : n(r.temp, 1) + ' °C'}
                </p>
                <div className="row wrap small muted num" style={{ gap: 14 }}>
                  <span className="row tight">
                    <Droplets size={15} />
                    {r.hum === null ? '–' : n(r.hum) + ' %'}
                  </span>
                  <span className="row tight">
                    <Wind size={15} />
                    NH₃ {r.nh3 === null ? '–' : n(r.nh3) + ' ppm'}
                  </span>
                  <span className="row tight">
                    <Thermometer size={15} />
                    {n(r.temp_min)}–{n(r.temp_max)} °C
                  </span>
                </div>
                <p className="small" style={{ marginTop: 12 }}>
                  <b className="num">{n(r.count)}</b> / {n(r.capacity)} {r.species && t(r.species)}
                  {r.simulated && <span className="muted"> · {t('mesure de démo')}</span>}
                </p>
                <div className="meter" style={{ marginTop: 6 }}>
                  <i
                    style={{
                      width: `${Math.min(100, (r.count / Math.max(1, r.capacity)) * 100)}%`,
                      background: '#8fd95a',
                    }}
                  />
                </div>
              </button>
            )
          })}
          {!data.length && <Empty>{t('Aucune chambre. L’administrateur peut en ajouter.')}</Empty>}
        </div>
      )}
      {open && <RoomSheet r={open} onClose={() => setOpen(null)} />}
    </Shell>
  )
}
// Détail d'une chambre : trois courbes.
function RoomSheet({ r, onClose }: { r: Row; onClose: () => void }) {
  const { t, n, date } = useI18n(),
    [h, setH] = useState<'24' | '168'>('24'),
    { data } = useApi<Row[]>(`/farm/rooms/${r.id}/readings?hours=${h}`, 30),
    f = (v: string) =>
      date(v, h === '24' ? { hour: '2-digit', minute: '2-digit' } : { weekday: 'short', hour: '2-digit' })
  const chart = (name: string, k: string, color: string, unit: string, min: number) => (
    <ChartCard title={name} side={unit} head={[t('Heure'), unit]} rows={data!.map(x => [f(x.at), n(x[k], 1)])}>
      <Lines
        min={min}
        labels={data!.map(x => f(x.at))}
        series={[{ name, color, values: data!.map(x => +(x[k] ?? 0)) }]}
        format={v => n(v, 1)}
      />
    </ChartCard>
  )
  return (
    <Sheet title={r.name} onClose={onClose} wide>
      <Tabs
        value={h}
        onChange={setH}
        items={[
          ['24', '24 h'],
          ['168', t('7 jours')],
        ]}
      />
      {!data ? (
        <Loading />
      ) : !data.length ? (
        <Empty>{t('Aucune mesure sur cette période.')}</Empty>
      ) : (
        <div className="grid">
          {chart(t('Température'), 'temp', C[1], '°C', 10)}
          {chart(t('Humidité'), 'hum', C[0], '%', 0)}
          {chart(t('Ammoniac'), 'nh3', C[3], 'ppm', 0)}
        </div>
      )}
    </Sheet>
  )
}
