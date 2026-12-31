'use client'
/** Briques communes : cartes, champs, formulaires, fenêtres, messages. */
import { X } from 'lucide-react'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'

const Toast = createContext<(m: string, bad?: boolean) => void>(() => {})
// toast('Enregistré') affiche un court message en bas de l'écran.
export const useToast = () => useContext(Toast)
export function ToastProvider({ children }: { children: ReactNode }) {
  const [m, setM] = useState<{ m: string; bad?: boolean; k: number } | null>(null)
  const { t } = useI18n()
  const show = useCallback((s: string, bad?: boolean) => setM({ m: s, bad, k: Date.now() }), [])
  useEffect(() => {
    if (!m) return
    const id = setTimeout(() => setM(null), 3800)
    return () => clearTimeout(id)
  }, [m])
  return (
    <Toast.Provider value={show}>
      {children}
      <div aria-live="polite">
        {m && (
          <div key={m.k} className={'toast' + (m.bad ? ' bad' : '')}>
            {t(m.m)}
          </div>
        )}
      </div>
    </Toast.Provider>
  )
}

/** Lance une action, affiche le résultat, empêche le double clic. */
export function useAction() {
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const lock = useRef(false)
  const run = useCallback(
    async (f: () => Promise<unknown>, ok?: string) => {
      if (lock.current) return false
      lock.current = true
      setBusy(true)
      try {
        await f()
        if (ok) toast(ok)
        return true
      } catch (e) {
        toast((e as Error).message, true)
        return false
      } finally {
        lock.current = false
        setBusy(false)
      }
    },
    [toast],
  )
  return { busy, run }
}

// Fenêtre : glisse du bas sur téléphone, au centre sur ordinateur. Échap la ferme.
export function Sheet({
  title,
  onClose,
  children,
  wide,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const { t } = useI18n()
  useEffect(() => {
    const d = ref.current
    if (d && !d.open) d.showModal()
    return () => d?.close()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      aria-label={title}
      onCancel={e => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="sheet">
        <header>
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('Fermer')}>
            <X size={20} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

// Bloc blanc arrondi, avec un titre facultatif.
export const Card = ({
  title,
  side,
  children,
  className = '',
}: {
  title?: ReactNode
  side?: ReactNode
  children: ReactNode
  className?: string
}) => (
  <section className={'card ' + className}>
    {(title || side) && (
      <header>
        <h3>{title}</h3>
        {side}
      </header>
    )}
    {children}
  </section>
)

// Un grand chiffre avec son nom.
export const Stat = ({
  name,
  value,
  sub,
  className = '',
}: {
  name: string
  value: ReactNode
  sub?: ReactNode
  className?: string
}) => (
  <div className={'card stat ' + className}>
    <span className="muted small">{name}</span>
    <b className="num">{value}</b>
    {sub && <span className="small muted">{sub}</span>}
  </div>
)

const TONE: Record<string, string> = {
  LIVREE: 'ok',
  PAYE: 'ok',
  SERVI: 'ok',
  GUERI: 'ok',
  NAISSANCE: 'ok',
  PRETE: 'lime',
  PRISE: 'info',
  EN_ROUTE: 'info',
  ENVOYE: 'info',
  FLYING: 'ok',
  STARTING: 'info',
  LANDING: 'info',
  NOUVELLE: 'warn',
  ATTENTE: 'warn',
  DECLARE: 'warn',
  MALADE: 'warn',
  WARNING: 'warn',
  REMBOURSER: 'bad',
  ANNULEE: 'bad',
  MORT: 'bad',
  STOCK_VIDE: 'bad',
  CRITICAL: 'bad',
  IN: 'ok',
  OUT: 'warn',
}
// Étiquette d'état ; la couleur dépend du code reçu.
export const Tag = ({ k }: { k: string }) => {
  const { t } = useI18n()
  return <span className={'tag ' + (TONE[k] ?? '')}>{t(label(k))}</span>
}

// Message quand il n'y a rien à montrer.
export const Empty = ({ icon, children }: { icon?: ReactNode; children: ReactNode }) => (
  <div className="empty">
    {icon}
    <div>{children}</div>
  </div>
)
export const Loading = () => {
  const { t } = useI18n()
  return (
    <div className="empty" role="status">
      {t('Chargement…')}
    </div>
  )
}

// Étiquette + champ + aide.
export function Field({ name, hint, children }: { name: string; hint?: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{name}</span>
      {children}
      {hint && <small>{hint}</small>}
    </label>
  )
}

/** Formulaire simple : renvoie les valeurs, garde la saisie en cas d'erreur. */
export function Form({
  onSave,
  submit,
  children,
  tone = '',
}: {
  onSave: (v: Record<string, string>, f: HTMLFormElement) => Promise<unknown>
  submit: string
  children: ReactNode
  tone?: string
}) {
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const { t } = useI18n()
  return (
    <form
      className="stack"
      onSubmit={async e => {
        e.preventDefault()
        if (busy) return
        const f = e.currentTarget
        setErr('')
        setBusy(true)
        try {
          await onSave(Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, String(v)])), f)
        } catch (x) {
          setErr((x as Error).message)
        } finally {
          setBusy(false)
        }
      }}
    >
      {children}
      {err && (
        <p className="err" role="alert">
          {t(err)}
        </p>
      )}
      <button className={'btn full ' + tone} disabled={busy}>
        {busy ? t('Un instant…') : submit}
      </button>
    </form>
  )
}
export const Tabs = <T extends string>({
  value,
  onChange,
  items,
}: {
  value: T
  onChange: (v: T) => void
  items: [T, string][]
}) => (
  <div className="tabs" role="tablist">
    {items.map(([k, n]) => (
      <button key={k} role="tab" aria-selected={k === value} onClick={() => onChange(k)}>
        {n}
      </button>
    ))}
  </div>
)
