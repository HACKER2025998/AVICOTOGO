'use client'
/** Suivi d'une commande : étapes, livreur sur la carte, code de remise et paiement. */
import { Copy, Phone } from 'lucide-react'
import dynamic from 'next/dynamic'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { useSession } from '@/components/Session'
import Site from '@/components/Site'
import { Card, Empty, Field, Form, Loading, Tag, useAction, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
const MapView = dynamic(() => import('@/components/Map'), { ssr: false })
const STEPS = ['NOUVELLE', 'PRETE', 'EN_ROUTE', 'LIVREE'],
  TEXT: Record<string, string> = {
    NOUVELLE: 'La ferme prépare votre commande.',
    PRETE: 'Votre commande est prête. Nous cherchons un livreur.',
    PRISE: 'Un livreur vient chercher votre commande à la ferme.',
    EN_ROUTE: 'Votre livreur est en route vers vous.',
    LIVREE: 'Commande livrée. Merci !',
    ANNULEE: 'Cette commande est annulée.',
  }
const PAY: Record<string, string> = {
  mobile_yas: 'Mixx by Yas',
  mobile_moov: 'Flooz',
  bank_name: 'Banque',
  bank_holder: 'Titulaire',
  bank_iban: 'Compte',
}
export default function Order() {
  const { id } = useParams<{ id: string }>(),
    { t, money, date } = useI18n(),
    { me, config } = useSession(),
    { data: o, error, reload } = useApi<Row>(me && /^\d+$/.test(id) ? '/orders/' + id : null, 8),
    { busy, run } = useAction(),
    toast = useToast()
  if (me === null)
    return (
      <Site>
        <Empty>
          <Link className="btn" href={'/connexion?retour=/commandes/' + id}>
            {t('Connexion')}
          </Link>
        </Empty>
      </Site>
    )
  if (error)
    return (
      <Site>
        <Empty>{t(error.message)}</Empty>
      </Site>
    )
  if (!o)
    return (
      <Site>
        <Loading />
      </Site>
    )
  const at = o.status === 'PRISE' ? 1 : STEPS.indexOf(o.status),
    toPay = o.pay_to && ['ATTENTE', 'DECLARE'].includes(o.payment_status) && o.status === 'NOUVELLE'
  return (
    <Site>
      <div className="stack" style={{ paddingBlock: 18, maxWidth: 780, margin: 'auto' }}>
        <div className="row wrap">
          <h1>{o.code}</h1>
          <Tag k={o.status} />
        </div>
        <Card>
          <p className="strong" style={{ fontSize: 18 }}>
            {t(TEXT[o.status])}
          </p>
          {at >= 0 && (
            <div className="track" style={{ marginTop: 14 }} aria-hidden>
              {STEPS.map((s, i) => (
                <i key={s} className={i <= at ? 'on' : ''} />
              ))}
            </div>
          )}
        </Card>
        {['PRETE', 'PRISE', 'EN_ROUTE'].includes(o.status) && (
          <Card className="dark row between">
            <div>
              <b>{t('Code de livraison')}</b>
              <p className="small muted">{t('Donnez-le au livreur seulement quand vous avez reçu votre commande.')}</p>
            </div>
            <b className="num" style={{ fontSize: 34, letterSpacing: 5 }}>
              {o.pin}
            </b>
          </Card>
        )}
        {o.driver && (
          <Card>
            <div className="row">
              <div className="grow">
                <b>{o.driver.name}</b>
                <p className="small muted">
                  {t('Votre livreur')}
                  {o.driver_at && ` · ${t('position de')} ${date(o.driver_at, { hour: '2-digit', minute: '2-digit' })}`}
                </p>
              </div>
              {o.driver.phone && (
                <a className="btn lime" href={`tel:${o.driver.phone}`}>
                  <Phone size={18} />
                  {t('Appeler')}
                </a>
              )}
            </div>
          </Card>
        )}
        {o.status !== 'ANNULEE' && config && (
          <MapView
            height={300}
            line={!o.driver_lat}
            follow
            pins={[
              { lat: +config.farm_lat, lng: +config.farm_lng, kind: 'farm', title: 'AVICOTOGO' },
              { lat: o.lat, lng: o.lng, kind: 'home', title: t('Votre adresse') },
              ...(o.driver_lat
                ? [{ lat: o.driver_lat, lng: o.driver_lng, kind: 'bike' as const, title: o.driver?.name }]
                : []),
            ]}
          />
        )}
        {toPay && (
          <Card title={t('Payer la commande')}>
            <div className="stack">
              <p>
                {t('Envoyez exactement')} <b className="num">{money(o.total)}</b>{' '}
                {t('puis donnez la référence de l’opération.')}
              </p>
              {o.pay_to.map((p: Row) => (
                <div key={p.key} className="row between">
                  <span className="muted">{t(PAY[p.key] ?? p.key)}</span>
                  <button
                    className="btn sm ghost"
                    onClick={() => navigator.clipboard?.writeText(p.value).then(() => toast('Copié'))}
                  >
                    <span className="num">{p.value}</span>
                    <Copy size={15} />
                  </button>
                </div>
              ))}
              <Form
                submit={o.payment_status === 'DECLARE' ? t('Corriger la référence') : t('J’ai payé')}
                onSave={async v => {
                  await api(`/orders/${id}/payment`, 'POST', v)
                  await reload()
                  toast('Merci. La ferme vérifie votre paiement.')
                }}
              >
                <Field name={t('Référence de l’opération')}>
                  <input name="ref" required minLength={4} maxLength={60} defaultValue={o.payment_ref ?? ''} />
                </Field>
              </Form>
            </div>
          </Card>
        )}
        <Card title={t('Détail')} side={<Tag k={o.payment_status} />}>
          <ul className="list num">
            {o.lines.map((l: Row, i: number) => (
              <li key={i}>
                <span className="grow">
                  {l.qty} × {t(l.name)}
                </span>
                <span>{money(l.qty * l.price)}</span>
              </li>
            ))}
            <li>
              <span className="grow">{t('Livraison')}</span>
              <span>{money(o.fee)}</span>
            </li>
            <li className="strong">
              <span className="grow">{t('Total')}</span>
              <span>{money(o.total)}</span>
            </li>
          </ul>
          <p className="small muted" style={{ marginTop: 12 }}>
            {o.address} · {date(o.created_at)}
          </p>
        </Card>
        {o.status === 'NOUVELLE' && (
          <button
            className="btn red"
            disabled={busy}
            onClick={() =>
              confirm(t('Annuler cette commande ?')) &&
              run(async () => {
                await api(`/orders/${id}/cancel`, 'POST')
                await reload()
              }, 'Commande annulée')
            }
          >
            {t('Annuler la commande')}
          </button>
        )}
      </div>
    </Site>
  )
}
