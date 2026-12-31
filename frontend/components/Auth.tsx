'use client'
/** Formulaires de connexion : client, équipe, code et Google. */
import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { api, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { COUNTRIES } from '@/lib/labels'
import { HOME, useSession } from './Session'
import { Brand, LangPicker } from './Site'
import { Card, Field, Form, Tabs } from './ui'

// Pays, dans la langue choisie et par ordre alphabétique.
export function CountrySelect({ value = 'TG' }: { value?: string }) {
  const { lang } = useI18n(),
    names = new Intl.DisplayNames([lang], { type: 'region' })
  return (
    <select name="country" defaultValue={value} autoComplete="country">
      {COUNTRIES.map(c => (
        <option key={c} value={c}>
          {names.of(c)}
        </option>
      ))}
    </select>
  )
}
// Deux étapes : l'e-mail (ou e-mail + mot de passe), puis le code.
export default function Auth({ staff }: { staff?: boolean }) {
  const { t, lang } = useI18n(),
    { refresh, config, me } = useSession(),
    router = useRouter(),
    [tab, setTab] = useState<'in' | 'up'>('in'),
    [step, setStep] = useState<Row | null>(null),
    [google, setGoogle] = useState<Row | null>(null),
    [err, setErr] = useState(''),
    box = useRef<HTMLDivElement>(null)
  const enter = useCallback(
    async (role: string) => {
      await refresh()
      const to = new URLSearchParams(location.search).get('retour')
      router.replace(to && /^\/[a-z0-9/]*$/i.test(to) && !to.startsWith('//') ? to : (HOME[role] ?? '/'))
    },
    [refresh, router],
  )
  useEffect(() => {
    if (me && !step) router.replace(HOME[me.role] ?? '/')
  }, [me]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (staff || !config?.google || step || google) return
    const init = () => {
      const g = (window as any).google?.accounts?.id
      if (!g || !box.current) return
      g.initialize({
        client_id: config.google,
        callback: async (r: Row) => {
          setErr('')
          try {
            const d = await api('/auth/google', 'POST', { credential: r.credential, lang })
            d.needProfile ? setGoogle({ ...d, credential: r.credential }) : await enter(d.role)
          } catch (e) {
            setErr((e as Error).message)
          }
        },
      })
      g.renderButton(box.current, {
        type: 'standard',
        shape: 'pill',
        size: 'large',
        text: 'continue_with',
        width: Math.min(380, box.current.clientWidth),
        locale: lang,
      })
    }
    if ((window as any).google) {
      init()
      return
    }
    const s = document.createElement('script')
    s.src = 'https://accounts.google.com/gsi/client'
    s.async = true
    s.onload = init
    document.head.append(s)
  }, [config, step, google, staff, lang, enter])
  // Première étape : l'API envoie un code et renvoie l'identifiant à vérifier.
  const ask = (path: string) => async (v: Record<string, string>) => {
    const d = await api('/auth/' + path, 'POST', { ...v, lang })
    setStep({ ...d, email: v.email })
  }
  return (
    <main className="auth">
      <div>
        <div className="row between">
          <Link href="/" className="icon-btn" aria-label={t('Accueil')}>
            <ArrowLeft size={20} className="flip" />
          </Link>
          <LangPicker />
        </div>
        <Brand />
        <Card>
          {step ? (
            <div className="stack">
              <h2>{t('Entrez votre code')}</h2>
              <p className="muted">
                {t('Si ce compte existe, un code à 6 chiffres a été envoyé à')} <b>{step.email}</b>.{' '}
                {t('Il est valable 10 minutes.')}
              </p>
              {step.demoCode && (
                <p className="tag lime" style={{ justifySelf: 'start', fontSize: 15 }}>
                  {t('Mode démo, votre code :')} <b className="num">{step.demoCode}</b>
                </p>
              )}
              <Form
                submit={t('Valider')}
                onSave={async v => {
                  const d = await api('/auth/verify', 'POST', { id: step.id, code: v.code })
                  await enter(d.role)
                }}
              >
                <Field name={t('Code')}>
                  <input
                    className="code num"
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    autoFocus
                  />
                </Field>
              </Form>
              <button className="btn ghost" onClick={() => setStep(null)}>
                {t('Recommencer')}
              </button>
            </div>
          ) : google ? (
            <div className="stack">
              <h2>{t('Encore deux informations')}</h2>
              <p className="muted">{google.email}</p>
              <Form
                submit={t('Créer mon compte')}
                onSave={async v => {
                  const d = await api('/auth/google', 'POST', { credential: google.credential, lang, ...v })
                  await enter(d.role)
                }}
              >
                <Field name={t('Téléphone')}>
                  <input name="phone" type="tel" required defaultValue="+228 " autoComplete="tel" />
                </Field>
                <Field name={t('Pays')}>
                  <CountrySelect />
                </Field>
              </Form>
            </div>
          ) : staff ? (
            <div className="stack">
              <div>
                <h1 style={{ fontSize: 26 }}>{t('Espace équipe')}</h1>
                <p className="muted">{t('Votre compte est créé par l’administrateur.')}</p>
              </div>
              <Form submit={t('Continuer')} onSave={ask('staff')}>
                <Field name={t('E-mail')}>
                  <input name="email" type="email" required autoComplete="username" />
                </Field>
                <Field name={t('Mot de passe')}>
                  <input name="password" type="password" required autoComplete="current-password" />
                </Field>
              </Form>
            </div>
          ) : (
            <div className="stack">
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  ['in', t('Connexion')],
                  ['up', t('Créer un compte')],
                ]}
              />
              {config?.google && <div ref={box} style={{ minHeight: 44, display: 'grid', justifyItems: 'center' }} />}
              {err && (
                <p className="err" role="alert">
                  {t(err)}
                </p>
              )}
              {tab === 'in' ? (
                <Form key="in" submit={t('Recevoir mon code')} onSave={ask('login')}>
                  <Field name={t('E-mail')} hint={t('Pas de mot de passe : nous vous envoyons un code.')}>
                    <input name="email" type="email" required autoComplete="email" />
                  </Field>
                </Form>
              ) : (
                <Form key="up" submit={t('Recevoir mon code')} onSave={ask('register')}>
                  <Field name={t('Nom')}>
                    <input name="name" required maxLength={80} autoComplete="name" />
                  </Field>
                  <Field name={t('E-mail')}>
                    <input name="email" type="email" required autoComplete="email" />
                  </Field>
                  <Field name={t('Téléphone')}>
                    <input name="phone" type="tel" required defaultValue="+228 " autoComplete="tel" />
                  </Field>
                  <Field name={t('Pays')}>
                    <CountrySelect />
                  </Field>
                </Form>
              )}
            </div>
          )}
        </Card>
        <p className="small muted" style={{ textAlign: 'center' }}>
          {staff ? (
            <Link href="/connexion">{t('Je suis client')}</Link>
          ) : (
            <Link href="/equipe">{t('Je travaille à la ferme')}</Link>
          )}
        </p>
      </div>
    </main>
  )
}
