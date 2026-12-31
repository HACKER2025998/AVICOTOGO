'use client'
/** Écran du livreur : prendre une course, suivre l'itinéraire, remettre contre le code du client. */
import { Bike, Navigation, Phone } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useEffect, useState } from 'react'
import { useSession } from '@/components/Session'
import Shell from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, Stat, Tabs, Tag, useAction, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
const MapView = dynamic(() => import('@/components/Map'), { ssr: false })

export default function Delivery() {
  const { t, money, n, date } = useI18n(),
    { config } = useSession(),
    { data, error, reload } = useApi<Row>('/delivery', 10),
    { busy, run } = useAction(),
    toast = useToast(),
    [tab, setTab] = useState<'mine' | 'available' | 'done'>('available'),
    [pin, setPin] = useState<Row | null>(null),
    [here, setHere] = useState<{ lat: number; lng: number } | null>(null),
    [noGps, setNoGps] = useState(false)
  const active = (data?.mine.length ?? 0) > 0
  useEffect(() => {
    if (active) setTab(x => (x === 'available' ? 'mine' : x))
  }, [active])
  useEffect(() => {
    // position partagée seulement pendant une course
    if (!active) return
    if (!navigator.geolocation || !window.isSecureContext) {
      setNoGps(true)
      return
    }
    let last = 0
    const id = navigator.geolocation.watchPosition(
      p => {
        const q = { lat: p.coords.latitude, lng: p.coords.longitude }
        setHere(q)
        setNoGps(false)
        if (Date.now() - last > 8000) {
          last = Date.now()
          api('/delivery/position', 'POST', q).catch(() => {})
        }
      },
      () => setNoGps(true),
      { enableHighAccuracy: true, maximumAge: 5000 },
    )
    return () => navigator.geolocation.clearWatch(id)
  }, [active])
  const act = (id: number, a: string, ok: string) =>
    run(async () => {
      try {
        await api(`/delivery/${id}/${a}`, 'POST')
      } finally {
        await reload()
      }
    }, ok)
  const farm = config && { lat: +config.farm_lat, lng: +config.farm_lng }
  return (
    <Shell title="Livraisons">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="stack">
          <div className="fit" style={{ ['--min' as string]: '105px' }}>
            <Stat name={t('Livrées aujourd’hui')} value={n(data.stats.n)} />
            <Stat name={t('Frais gagnés')} value={n(data.stats.fees)} sub="FCFA" />
            <Stat name={t('Espèces à remettre')} value={n(data.stats.cash)} sub="FCFA" />
          </div>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              ['available', `${t('Disponibles')} (${data.available.length})`],
              ['mine', `${t('En cours')} (${data.mine.length})`],
              ['done', t('Terminées')],
            ]}
          />
          {tab === 'mine' && noGps && active && (
            <p className="err">{t('Votre position n’est pas partagée. Autorisez la localisation (site en HTTPS).')}</p>
          )}
          {tab === 'mine' && farm && active && (
            <MapView
              height={300}
              follow
              pins={[
                { ...farm, kind: 'farm', title: t('La ferme') },
                ...data.mine.map((o: Row) => ({ lat: o.lat, lng: o.lng, kind: 'home' as const, title: o.code })),
                ...(here ? [{ ...here, kind: 'bike' as const, title: t('Vous') }] : []),
              ]}
            />
          )}
          {tab !== 'done' && (
            <div className="grid">
              {data[tab].map((o: Row) => {
                const go = o.status === 'PRISE' ? farm : o
                return (
                  <Card
                    key={o.id}
                    title={o.code}
                    side={o.status ? <Tag k={o.status} /> : <span className="tag lime num">{money(o.fee)}</span>}
                  >
                    <div className="stack">
                      <div>
                        <b>{o.address}</b>
                        <p className="muted small">
                          {n(o.distance_km, 1)} km · {o.summary}
                        </p>
                        {o.name && (
                          <p>
                            {o.name}
                            {o.note && <span className="muted"> · {o.note}</span>}
                          </p>
                        )}
                      </div>
                      <p
                        className={'tag ' + (o.payment_method === 'LIVRAISON' ? 'warn' : 'ok')}
                        style={{ justifySelf: 'start' }}
                      >
                        {o.payment_method === 'LIVRAISON' ? `${t('À encaisser')} : ${money(o.total)}` : t('Déjà payée')}
                      </p>
                      {tab === 'available' ? (
                        <button
                          className="btn lime full"
                          disabled={busy}
                          onClick={() => act(o.id, 'accept', 'Course acceptée')}
                        >
                          <Bike size={19} />
                          {t('Accepter')}
                        </button>
                      ) : (
                        <>
                          <div className="two">
                            <a className="btn ghost" href={`tel:${o.phone}`}>
                              <Phone size={18} />
                              {t('Appeler')}
                            </a>
                            <a
                              className="btn ghost"
                              target="_blank"
                              rel="noreferrer"
                              href={`https://www.google.com/maps/dir/?api=1&destination=${go?.lat},${go?.lng}`}
                            >
                              <Navigation size={18} />
                              {t('Itinéraire')}
                            </a>
                          </div>
                          {o.status === 'PRISE' ? (
                            <>
                              <button
                                className="btn lime full"
                                disabled={busy}
                                onClick={() => act(o.id, 'start', 'Bonne route !')}
                              >
                                {t('J’ai récupéré la commande')}
                              </button>
                              <button
                                className="btn red full"
                                disabled={busy}
                                onClick={() => act(o.id, 'release', 'Course rendue')}
                              >
                                {t('Rendre la course')}
                              </button>
                            </>
                          ) : (
                            <button className="btn lime full" onClick={() => setPin(o)}>
                              {t('Remettre la commande')}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </Card>
                )
              })}
              {!data[tab].length && (
                <Empty icon={<Bike size={34} />}>
                  {t(
                    tab === 'available'
                      ? 'Aucune course libre. La liste se met à jour toute seule.'
                      : 'Aucune course en cours.',
                  )}
                </Empty>
              )}
            </div>
          )}
          {tab === 'done' && (
            <Card>
              {data.done.length ? (
                <ul className="list">
                  {data.done.map((o: Row) => (
                    <li key={o.id}>
                      <div className="grow">
                        <b>{o.code}</b>
                        <p className="small muted">
                          {o.address} · {date(o.delivered_at)}
                        </p>
                      </div>
                      <b className="num">{money(o.fee)}</b>
                    </li>
                  ))}
                </ul>
              ) : (
                <Empty>{t('Aucune livraison terminée.')}</Empty>
              )}
            </Card>
          )}
          {pin && (
            <Sheet title={t('Code du client')} onClose={() => setPin(null)}>
              {pin.payment_method === 'LIVRAISON' && (
                <p className="tag warn" style={{ justifySelf: 'start', fontSize: 16 }}>
                  {t('À encaisser')} : {money(pin.total)}
                </p>
              )}
              <Form
                submit={t('Commande remise')}
                tone="lime"
                onSave={async v => {
                  await api(`/delivery/${pin.id}/deliver`, 'POST', v)
                  setPin(null)
                  toast('Livraison terminée')
                  await reload()
                }}
              >
                <Field name={t('Demandez au client son code à 4 chiffres')}>
                  <input
                    className="code num"
                    name="pin"
                    inputMode="numeric"
                    pattern="[0-9]{4}"
                    maxLength={4}
                    required
                    autoFocus
                    autoComplete="off"
                  />
                </Field>
              </Form>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
