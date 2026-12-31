'use client'
/** Lecteur vidéo en direct (HLS), qui se reconnecte seul. */
import { Maximize, VideoOff } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useI18n } from '@/lib/i18n'

/** Flux vidéo en direct (HLS), servi par l'API avec la session de l'utilisateur. */
export default function Live({ id, name, demo }: { id: number; name: string; demo?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null),
    { t } = useI18n(),
    [state, setState] = useState<'load' | 'on' | 'off'>('load')
  useEffect(() => {
    const v = ref.current!,
      src = `/api/media/${id}/index.m3u8`
    let hls: import('hls.js').default | undefined,
      dead = false,
      timer: ReturnType<typeof setTimeout>
    const retry = () => {
      setState('off')
      timer = setTimeout(start, 8000)
    }
    async function start() {
      if (dead) return
      const { default: Hls } = await import('hls.js')
      if (dead) return
      hls?.destroy()
      if (Hls.isSupported()) {
        hls = new Hls({ liveSyncDurationCount: 2, manifestLoadingTimeOut: 18000 })
        hls.loadSource(src)
        hls.attachMedia(v)
        hls.on(Hls.Events.MANIFEST_PARSED, () => v.play().catch(() => {}))
        hls.on(Hls.Events.ERROR, (_, d) => {
          if (d.fatal) {
            hls?.destroy()
            if (!dead) retry()
          }
        })
      } else {
        v.src = src
        v.onerror = retry
        v.play().catch(() => {})
      }
    }
    v.onplaying = () => setState('on')
    start()
    return () => {
      dead = true
      clearTimeout(timer)
      hls?.destroy()
      v.removeAttribute('src')
      v.load()
    }
  }, [id])
  return (
    <div className="video">
      <video ref={ref} muted playsInline autoPlay aria-label={name} />
      {state !== 'on' && (
        <div className="over">
          {state === 'off' ? (
            <>
              <VideoOff size={26} />
              <span>{t('Pas de signal. Nouvel essai…')}</span>
            </>
          ) : (
            t('Connexion à la caméra…')
          )}
        </div>
      )}
      <div className="tl">
        {state === 'on' && <span className="tag bad">● {t('Direct')}</span>}
        {demo && <span className="tag lime">{t('Démo')}</span>}
      </div>
      {state === 'on' && (
        <button
          className="icon-btn flat"
          style={{ position: 'absolute', bottom: 6, insetInlineEnd: 6 }}
          aria-label={t('Plein écran')}
          onClick={() => ref.current?.requestFullscreen?.()}
        >
          <Maximize size={20} />
        </button>
      )}
    </div>
  )
}
