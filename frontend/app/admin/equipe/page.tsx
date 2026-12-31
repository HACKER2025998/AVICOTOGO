'use client'
/** Qui est connecté et qui a fait quoi. */
import { useState } from 'react'
import { useSession } from '@/components/Session'
import Shell from '@/components/Shell'
import { Card, Empty, Loading, Tabs, useAction } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
export default function Activity() {
  const { t, date } = useI18n(),
    { me } = useSession(),
    { run } = useAction(),
    [tab, setTab] = useState<'on' | 'log'>('on'),
    [q, setQ] = useState(''),
    { data, reload, error } = useApi<Row[]>('/admin/presence', 15),
    { data: log } = useApi<Row[]>(tab === 'log' ? '/admin/audit?q=' + encodeURIComponent(q) : null, 15)
  return (
    <Shell title="Activité">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !data ? (
        <Loading />
      ) : (
        <div className="stack">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              ['on', `${t('Connectés')} (${new Set(data.filter(s => s.online).map(s => s.user_id)).size})`],
              ['log', t('Qui a fait quoi')],
            ]}
          />
          {tab === 'on' ? (
            <Card>
              <ul className="list">
                {data.map(s => (
                  <li key={s.id}>
                    <i
                      style={{
                        width: 11,
                        height: 11,
                        borderRadius: 9,
                        flex: 'none',
                        background: s.online ? 'var(--green)' : '#c3cbb8',
                      }}
                    />
                    <div className="grow">
                      <b>{s.name}</b>
                      <p className="small muted">
                        {t(label(s.role))} · {s.online ? t('en ligne') : `${t('vu')} ${date(s.last_seen)}`}
                        {s.ip && ` · ${s.ip}`}
                      </p>
                    </div>
                    {me?.role === 'ADMIN' && (
                      <button
                        className="btn sm ghost"
                        onClick={() =>
                          confirm(t('Déconnecter cette personne ?')) &&
                          run(async () => {
                            await api('/admin/presence/' + s.id, 'DELETE')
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
          ) : (
            <>
              <input
                className="input"
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder={t('Chercher un nom ou une action')}
                aria-label={t('Chercher un nom ou une action')}
              />
              <Card>
                {log?.length ? (
                  <ul className="list">
                    {log.map(a => (
                      <li key={a.id}>
                        <div className="grow">
                          <b>{a.user_name}</b> <span className="tag">{t(a.action)}</span>
                          <p className="small muted" style={{ overflowWrap: 'anywhere' }}>
                            {[a.target, a.detail].filter(Boolean).join(' · ')}
                          </p>
                        </div>
                        <span className="small muted right">{date(a.at)}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>{t('Aucune action trouvée.')}</Empty>
                )}
              </Card>
            </>
          )}
        </div>
      )}
    </Shell>
  )
}
