'use client'
/** Panier : quantités, adresse sur la carte, prix de livraison en direct, moyen de paiement. */
import { Crosshair, ShoppingBasket, Trash2 } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { Qty } from '@/components/Products'
import { useSession } from '@/components/Session'
import Site from '@/components/Site'
import { Card, Empty, Field, Form, Loading, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
const MapView = dynamic(() => import('@/components/Map'), { ssr: false })

export default function Cart() {
  const { t, money, n } = useI18n(),
    { me, cart, setQty, clear, config } = useSession(),
    { data } = useApi<Row[]>('/public/products'),
    router = useRouter(),
    toast = useToast()
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null),
    [quote, setQuote] = useState<Row | null>(null),
    [far, setFar] = useState('')
  useEffect(() => {
    if (me?.lat && !pos) setPos({ lat: me.lat, lng: me.lng })
  }, [me]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!pos || !me) return
    let on = true
    setQuote(null)
    setFar('')
    api(`/orders/quote?lat=${pos.lat}&lng=${pos.lng}`)
      .then(q => on && setQuote(q))
      .catch(e => on && setFar(e.message))
    return () => {
      on = false
    }
  }, [pos, me])
  const lines = cart.flatMap(l => {
      const p = data?.find(x => x.id === l.id)
      return p ? [{ ...l, p }] : []
    }),
    sub = lines.reduce((s, l) => s + l.qty * l.p.price, 0)
  const locate = () =>
    navigator.geolocation
      ? navigator.geolocation.getCurrentPosition(
          g => setPos({ lat: g.coords.latitude, lng: g.coords.longitude }),
          () => toast('Position non disponible. Touchez la carte pour placer le point.', true),
          { enableHighAccuracy: true, timeout: 12000 },
        )
      : toast('Position non disponible. Touchez la carte pour placer le point.', true)
  if (!data)
    return (
      <Site>
        <Loading />
      </Site>
    )
  if (!lines.length)
    return (
      <Site>
        <Empty icon={<ShoppingBasket size={34} />}>
          <p>{t('Votre panier est vide.')}</p>
          <p style={{ marginTop: 14 }}>
            <Link className="btn lime" href="/boutique">
              {t('Voir la boutique')}
            </Link>
          </p>
        </Empty>
      </Site>
    )
  const home = pos ?? { lat: 6.1725, lng: 1.2314 }
  return (
    <Site>
      <div className="stack" style={{ paddingBlock: 18, maxWidth: 780, margin: 'auto' }}>
        <h1>{t('Panier')}</h1>
        <Card>
          <ul className="list">
            {lines.map(l => (
              <li key={l.id}>
                <img
                  src={l.p.photo ?? '/icon.svg'}
                  alt=""
                  style={{ width: 62, height: 62, objectFit: 'cover', borderRadius: 16 }}
                />
                <div className="grow">
                  <b>{t(l.p.name)}</b>
                  <div className="small muted num">
                    {money(l.p.price)} / {t(l.p.unit)}
                  </div>
                  {l.qty > l.p.available && (
                    <div className="small" style={{ color: 'var(--red)' }}>
                      {t('Il en reste {n}', { n: l.p.available })}
                    </div>
                  )}
                </div>
                <div style={{ display: 'grid', justifyItems: 'end', gap: 4 }}>
                  <Qty value={l.qty} max={l.p.available} onChange={q => setQty(l.id, q)} />
                  <button className="small muted row tight" style={{ minHeight: 30 }} onClick={() => setQty(l.id, 0)}>
                    <Trash2 size={14} />
                    {t('Retirer')}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </Card>
        {me === null ? (
          <Card title={t('Connectez-vous pour commander')}>
            <p className="muted" style={{ marginBottom: 14 }}>
              {t('Votre panier est gardé.')}
            </p>
            <Link className="btn full" href="/connexion?retour=/panier">
              {t('Connexion')}
            </Link>
          </Card>
        ) : me && me.role !== 'CLIENT' && me.role !== 'ADMIN' ? (
          <Empty>{t('Les commandes se font avec un compte client.')}</Empty>
        ) : (
          me && (
            <Form
              submit={quote ? t('Commander') + ' · ' + money(sub + quote.fee) : t('Commander')}
              tone="lime"
              onSave={async v => {
                if (!pos) throw new Error('Placez votre adresse sur la carte')
                const o = await api('/orders', 'POST', {
                  ...v,
                  lat: pos.lat,
                  lng: pos.lng,
                  lines: lines.map(l => ({ productId: l.id, qty: l.qty })),
                })
                clear()
                router.push('/commandes/' + o.id)
              }}
            >
              <Card
                title={t('Livraison')}
                side={
                  <button type="button" className="btn sm ghost" onClick={locate}>
                    <Crosshair size={16} />
                    {t('Ma position')}
                  </button>
                }
              >
                <div className="stack">
                  <p className="small muted">{t('Touchez la carte ou déplacez le point rouge jusqu’à votre porte.')}</p>
                  <MapView
                    height={270}
                    pins={[{ ...home, kind: 'home', title: t('Votre adresse') }]}
                    onPick={(lat, lng) => setPos({ lat, lng })}
                  />
                  {far ? (
                    <p className="err">{t(far)}</p>
                  ) : (
                    quote && (
                      <p className="row between">
                        <span>
                          {t('Distance')} · {n(quote.km, 1)} km
                        </span>
                        <b className="num">{money(quote.fee)}</b>
                      </p>
                    )
                  )}
                  <Field name={t('Repère ou adresse')} hint={t('Exemple : près de l’école, portail bleu')}>
                    <input name="address" required maxLength={200} defaultValue={me.address ?? ''} />
                  </Field>
                  <div className="two">
                    <Field name={t('Nom')}>
                      <input name="name" required maxLength={80} defaultValue={me.name} autoComplete="name" />
                    </Field>
                    <Field name={t('Téléphone')}>
                      <input name="phone" type="tel" required defaultValue={me.phone ?? ''} autoComplete="tel" />
                    </Field>
                  </div>
                  <Field name={t('Note pour le livreur')}>
                    <input name="note" maxLength={300} />
                  </Field>
                </div>
              </Card>
              <Card title={t('Paiement')}>
                <div className="stack">
                  {(
                    [
                      ['LIVRAISON', 'À la livraison', 'Vous payez le livreur en recevant la commande.', true],
                      [
                        'MOBILE',
                        'Mobile money',
                        'Mixx by Yas ou Flooz. Les numéros s’affichent après la commande.',
                        config?.mobile,
                      ],
                      ['VIREMENT', 'Virement bancaire', 'Les coordonnées s’affichent après la commande.', config?.bank],
                    ] as const
                  )
                    .filter(x => x[3])
                    .map(([k, a, b], i) => (
                      <label key={k} className="choice">
                        <input type="radio" name="payment" value={k} defaultChecked={!i} />
                        <span>
                          {t(a)}
                          <br />
                          <span className="small muted" style={{ fontWeight: 400 }}>
                            {t(b)}
                          </span>
                        </span>
                      </label>
                    ))}
                </div>
              </Card>
              <Card className="tint">
                <div className="stack tight num">
                  <p className="row between">
                    <span>{t('Produits')}</span>
                    <span>{money(sub)}</span>
                  </p>
                  <p className="row between">
                    <span>{t('Livraison')}</span>
                    <span>{quote ? money(quote.fee) : '–'}</span>
                  </p>
                  <p className="row between strong" style={{ fontSize: 19 }}>
                    <span>{t('Total')}</span>
                    <span>{quote ? money(sub + quote.fee) : '–'}</span>
                  </p>
                </div>
              </Card>
            </Form>
          )
        )}
      </div>
    </Site>
  )
}
