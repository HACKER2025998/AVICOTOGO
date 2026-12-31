'use client'
/** Installation de l'application sur le téléphone et bandeau hors ligne. */
import { Download } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useI18n } from '@/lib/i18n'
import { useToast } from './ui'

// Chrome et Edge préviennent une seule fois que l'application est installable : on garde l'événement
// dès le chargement du module, car le bouton n'est pas toujours affiché à ce moment-là.
type InstallEvent = Event & { prompt: () => Promise<{ outcome: string }> }
let saved: InstallEvent | null = null
if (typeof window !== 'undefined')
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault()
    saved = e as InstallEvent
    window.dispatchEvent(new Event('avico-install'))
  })

/** Bouton « Installer l'application ». Rien ne s'affiche si elle est déjà installée ou si le navigateur ne le permet pas. */
export default function InstallApp() {
  const { t } = useI18n(),
    toast = useToast(),
    [mode, setMode] = useState<'button' | 'iphone' | null>(null)
  useEffect(() => {
    const look = () => {
      const installed = matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone
      // Safari sur iPhone n'a pas de bouton d'installation : on explique le geste à faire.
      setMode(installed ? null : saved ? 'button' : /iPhone|iPad/.test(navigator.userAgent) ? 'iphone' : null)
    }
    look()
    window.addEventListener('avico-install', look)
    return () => window.removeEventListener('avico-install', look)
  }, [])
  if (!mode) return null
  // Ouvre la fenêtre d'installation du navigateur.
  const install = async () => {
    const r = await saved?.prompt()
    saved = null
    setMode(null)
    if (r?.outcome === 'accepted') toast('Application installée')
  }
  return (
    <div className="install">
      <img src="/icon-192.png" alt="" width={48} height={48} />
      <div className="grow">
        <b>{t('Installer l’application')}</b>
        <p className="small">
          {t(
            mode === 'iphone'
              ? 'Sur iPhone : touchez Partager, puis « Sur l’écran d’accueil ».'
              : 'Ouvrez AVICOTOGO depuis l’écran d’accueil, comme une vraie application.',
          )}
        </p>
      </div>
      {mode === 'button' && (
        <button className="btn lime icon-only" onClick={install} aria-label={t('Installer l’application')}>
          <Download size={20} />
        </button>
      )}
    </div>
  )
}

/** Bandeau affiché quand le téléphone perd le réseau. */
export function OfflineBanner() {
  const { t } = useI18n(),
    [off, setOff] = useState(false)
  useEffect(() => {
    const look = () => setOff(!navigator.onLine)
    look()
    window.addEventListener('online', look)
    window.addEventListener('offline', look)
    return () => {
      window.removeEventListener('online', look)
      window.removeEventListener('offline', look)
    }
  }, [])
  return off ? (
    <p className="offline" role="status">
      {t('Pas de réseau. Les données affichées peuvent être anciennes.')}
    </p>
  ) : null
}
