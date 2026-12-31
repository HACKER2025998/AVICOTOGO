'use client'
/** Formulaire des informations personnelles. */
import { LogOut, Smartphone } from 'lucide-react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { api, useApi, type Row } from '@/lib/api'
import { LANGS, useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
import { CountrySelect } from './Auth'
import { useSession } from './Session'
import { Card, Field, Form, useAction, useToast } from './ui'
const MapView = dynamic(() => import('./Map'), { ssr: false })

// Nom, téléphone, pays, langue, et l'adresse sur la carte pour un client.
export default function ProfileForm() {
  const { t, lang, setLang, date } = useI18n(),
    { me, refresh, logout } = useSession(),
    toast = useToast(),
    router = useRouter(),
    { data, reload } = useApi<Row[]>(me ? '/me/sessions' : null),
    { run } = useAction(),
    [pos, setPos] = useState<{ lat: number; lng: number } | null>(null)
  useEffect(() => {
    if (me?.lat) setPos({ lat: me.lat, lng: me.lng })
  }, [me])
  if (!me) return null
  const client = me.role === 'CLIENT'
  return (
    <div className="cols stack" style={{ maxWidth: 1080 }}>
      <div className="stack">
        <Card title={t('Mes informations')} side={<span className="tag lime">{t(label(me.role))}</span>}>
          <Form
            submit={t('Enregistrer')}
            onSave={async v => {
              await api('/me', 'PUT', { ...v, ...(pos ?? {}) })
              await setLang(v.lang)
              await refresh()
              toast('Enregistré')
            }}
          >
            <Field name={t('Nom')}>
              <input name="name" required maxLength={80} defaultValue={me.name} autoComplete="name" />
            </Field>
            <p className="small muted">
              {t('E-mail')} : {me.email}
            </p>
            <div className="two">
              <Field name={t('Téléphone')}>
                <input name="phone" type="tel" required defaultValue={me.phone ?? ''} autoComplete="tel" />
              </Field>
              <Field name={t('Pays')}>
                <CountrySelect value={me.country} />
              </Field>
            </div>
            <Field name={t('Langue')}>
              <select name="lang" defaultValue={lang}>
                {Object.entries(LANGS).map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
            </Field>
            {client && (
              <>
                <Field name={t('Repère ou adresse')}>
                  <input name="address" maxLength={200} defaultValue={me.address ?? ''} />
                </Field>
                <p className="small muted">{t('Touchez la carte ou déplacez le point rouge jusqu’à votre porte.')}</p>
                <MapView
                  height={240}
                  pins={[{ ...(pos ?? { lat: 6.1725, lng: 1.2314 }), kind: 'home', title: t('Votre adresse') }]}
                  onPick={(lat, lng) => setPos({ lat, lng })}
                />
              </>
            )}
          </Form>
        </Card>
      </div>
      <div className="stack">
        {me.expires_at && (
          <Card className="tint">
            <b>{t(label(me.contract))}</b>
            <p className="muted">
              {t('Compte valable jusqu’au')} {date(me.expires_at, { day: 'numeric', month: 'long', year: 'numeric' })}
            </p>
          </Card>
        )}
        {me.has_password && (
          <Card title={t('Changer mon mot de passe')}>
            <Form
              submit={t('Changer')}
              onSave={async (v, f) => {
                await api('/me/password', 'POST', v)
                f.reset()
                toast('Mot de passe changé')
              }}
            >
              <Field name={t('Mot de passe actuel')}>
                <input name="current" type="password" required autoComplete="current-password" />
              </Field>
              <Field name={t('Nouveau mot de passe')} hint={t('10 caractères au minimum')}>
                <input name="next" type="password" required minLength={10} maxLength={72} autoComplete="new-password" />
              </Field>
            </Form>
          </Card>
        )}
        <Card title={t('Appareils connectés')}>
          <ul className="list">
            {data?.map(s => (
              <li key={s.id}>
                <Smartphone size={20} />
                <div className="grow small">
                  <b>{/iPhone|Android|Mobile/.test(s.agent) ? t('Téléphone') : t('Ordinateur')}</b>
                  {s.current && <> · {t('cet appareil')}</>}
                  <div className="muted">{date(s.last_seen)}</div>
                </div>
                {!s.current && (
                  <button
                    className="btn sm ghost"
                    onClick={() =>
                      run(async () => {
                        await api('/me/sessions/' + s.id, 'DELETE')
                        await reload()
                      })
                    }
                  >
                    {t('Déconnecter')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>
        <button
          className="btn red"
          onClick={async () => {
            await logout()
            router.push('/')
          }}
        >
          <LogOut size={18} />
          {t('Se déconnecter')}
        </button>
      </div>
    </div>
  )
}
