'use client'
/** Pilotage et suivi du drone : décollage, retour, vidéo, télémétrie et trajet sur la carte. */
import { BatteryMedium, Drone, Gauge, MoveUp, Timer } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import Live from '@/components/Live'
import { useSession } from '@/components/Session'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Loading, Tabs, Tag, useAction } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
const MapView = dynamic(() => import('@/components/Map'), { ssr: false })
export default function DronePage() {
  const { t, n } = useI18n(),
    write = useCanWrite(),
    { config } = useSession(),
    { run, busy } = useAction(),
    { data, reload, error } = useApi<Row[]>('/farm/devices?kind=DRONE', 2),
    { data: parcels } = useApi<Row[]>('/farm/parcels'),
    [sel, setSel] = useState(''),
    [trail, setTrail] = useState<[number, number][]>([])
  const d = data?.find(x => String(x.id) === sel) ?? data?.[0],
    fly = d && d.state !== 'IDLE',
    min = d?.flight_started ? Math.max(0, (Date.now() - +new Date(d.flight_started)) / 1000) : 0
  // Trajet : on ajoute chaque nouvelle position, et on efface quand le drone est rentré.
  useEffect(() => {
    if (!d) return
    if (d.state === 'IDLE') setTrail(x => (x.length ? [] : x))
    else if (d.lat) setTrail(x => [...x.slice(-400), [d.lat, d.lng]])
  }, [d?.lat, d?.lng, d?.state, d?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  const act = (a: string, ok: string) =>
    run(async () => {
      await api(`/farm/drones/${d!.id}/${a}`, 'POST')
      await reload()
    }, ok)
  return (
    <Shell title="Drone">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : !d ? (
        <Empty icon={<Drone size={34} />}>
          {t('Aucun drone. L’administrateur peut en ajouter dans Administration, Appareils.')}
        </Empty>
      ) : (
        <div className="stack">
          {data.length > 1 && (
            <Tabs
              value={String(d.id)}
              onChange={v => {
                setSel(v)
                setTrail([])
              }}
              items={data.map(x => [String(x.id), x.name])}
            />
          )}
          <div className="cols stack">
            <div className="stack">
              {fly && d.has_stream ? (
                <Live id={d.id} name={d.name} demo={d.simulated} />
              ) : (
                <div className="video">
                  <div className="over">
                    <Drone size={44} />
                    <b>{d.name}</b>
                    <span>{t('La vidéo s’allume au décollage.')}</span>
                  </div>
                </div>
              )}
              <div className="fit" style={{ ['--min' as string]: '130px' }}>
                {(
                  [
                    [BatteryMedium, 'Batterie', d.battery === null ? '–' : n(d.battery) + ' %'],
                    [MoveUp, 'Altitude', d.alt === null ? '–' : n(d.alt) + ' m'],
                    [Gauge, 'Vitesse', d.speed === null ? '–' : n(+d.speed * 3.6) + ' km/h'],
                    [Timer, 'Temps de vol', `${Math.floor(min / 60)}:${String(Math.floor(min % 60)).padStart(2, '0')}`],
                  ] as const
                ).map(([I, a, v]) => (
                  <div key={a} className="card stat">
                    <span className="row tight small muted">
                      <I size={16} />
                      {t(a)}
                    </span>
                    <b className="num">{v}</b>
                  </div>
                ))}
              </div>
            </div>
            <div className="stack">
              <Card title={d.name} side={<Tag k={d.state} />}>
                {write ? (
                  fly ? (
                    <button
                      className="btn red full"
                      disabled={busy || d.state === 'LANDING'}
                      onClick={() => act('land', 'Retour demandé')}
                    >
                      {t('Rentrer à la base')}
                    </button>
                  ) : (
                    <button className="btn lime full" disabled={busy} onClick={() => act('start', 'Décollage demandé')}>
                      {t('Démarrer le drone')}
                    </button>
                  )
                ) : (
                  <p className="muted">{t('Vous suivez le vol en lecture seule.')}</p>
                )}
                <p className="small muted" style={{ marginTop: 10 }}>
                  {t(
                    d.simulated
                      ? 'Drone de démo : le vol et la vidéo sont simulés.'
                      : 'Vérifiez que personne n’est sous le drone avant de décoller.',
                  )}
                </p>
              </Card>
              {config && (
                <MapView
                  satellite
                  height={330}
                  follow
                  trail={trail}
                  pins={[
                    { lat: +config.farm_lat, lng: +config.farm_lng, kind: 'farm', title: t('La ferme') },
                    ...(parcels ?? [])
                      .filter(p => p.lat)
                      .map(p => ({ lat: p.lat, lng: p.lng, kind: 'field' as const, title: p.name })),
                    ...(d.lat ? [{ lat: d.lat, lng: d.lng, kind: 'drone' as const, title: d.name }] : []),
                  ]}
                />
              )}
            </div>
          </div>
        </div>
      )}
    </Shell>
  )
}
