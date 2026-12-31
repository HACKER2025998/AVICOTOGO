'use client'
/** Toutes les caméras en direct. */
import { Cctv } from 'lucide-react'
import Live from '@/components/Live'
import Shell from '@/components/Shell'
import { Card, Empty, Loading } from '@/components/ui'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
export default function Cameras() {
  const { t } = useI18n(),
    { data, error } = useApi<Row[]>('/farm/devices?kind=CAMERA')
  return (
    <Shell title="Caméras">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : data.length ? (
        <div className="grid" style={{ ['--min' as string]: '380px' }}>
          {data.map(c => (
            <Card key={c.id}>
              <Live id={c.id} name={c.name} demo={c.simulated} />
              <div style={{ marginTop: 12 }}>
                <b>{c.name}</b>
                <p className="small muted">{c.room ?? '–'}</p>
              </div>
            </Card>
          ))}
        </div>
      ) : (
        <Empty icon={<Cctv size={34} />}>
          {t('Aucune caméra. L’administrateur peut en ajouter dans Administration, Appareils.')}
        </Empty>
      )}
    </Shell>
  )
}
