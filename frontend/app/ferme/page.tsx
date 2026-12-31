'use client'
/** Tableau de bord de la ferme. Il se met à jour toutes les 30 secondes. */
import Link from 'next/link'
import { Bars, C, ChartCard, Lines, Ring } from '@/components/charts'
import Shell from '@/components/Shell'
import { SpeciesIcon } from '@/components/Species'
import { Card, Empty, Loading, Stat, Tag } from '@/components/ui'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
const D: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short' }
export default function Farm() {
  const { t, n, date } = useI18n(),
    { data: o, error } = useApi<Row>('/farm/overview', 30)
  const sum = (a: Row[], k: string) => a.reduce((s, r) => s + Number(r[k]), 0)
  return (
    <Shell title="Ferme">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : !o ? (
        <Loading />
      ) : (
        <div className="stack">
          <div className="fit" style={{ ['--min' as string]: '150px' }}>
            <Stat className="dark" name={t('Animaux')} value={n(sum(o.species, 'count'))} sub={t('sujets vivants')} />
            <Stat
              name={t('Œufs aujourd’hui')}
              value={n(o.eggs.at(-1).good)}
              sub={`${n(o.eggs.at(-1).broken)} ${t('cassés')}`}
            />
            <Stat name={t('Malades')} value={n(sum(o.species, 'sick'))} sub={t('à suivre')} />
            <Stat name={t('Morts ce mois')} value={n(sum(o.species, 'deaths'))} sub={t('sujets')} />
          </div>
          <div className="cols stack">
            <div className="stack">
              <Card
                title={t('Nos animaux')}
                side={
                  <Link className="btn sm ghost" href="/ferme/animaux">
                    {t('Voir')}
                  </Link>
                }
              >
                <ul className="list">
                  {o.species.map((s: Row) => (
                    <li key={s.id}>
                      <span className="bubble">
                        <SpeciesIcon k={s.icon} />
                      </span>
                      <div className="grow">
                        <b>{t(s.name)}</b>
                        <p className="small muted num">
                          {t('Malades')} : {n(s.sick)} · {t('Morts ce mois')} : {n(s.deaths)}
                        </p>
                      </div>
                      <b className="num" style={{ fontSize: 21 }}>
                        {n(s.count)}
                      </b>
                    </li>
                  ))}
                </ul>
              </Card>
              <div className="grid">
                <ChartCard
                  title={t('Œufs ramassés')}
                  side={t('14 jours')}
                  head={[t('Jour'), t('Bons'), t('Cassés')]}
                  rows={o.eggs.map((e: Row) => [date(e.day, D), n(e.good), n(e.broken)])}
                >
                  <Bars
                    data={o.eggs.map((e: Row) => ({ label: date(e.day, { day: 'numeric' }), value: +e.good }))}
                    format={v => n(v)}
                  />
                </ChartCard>
                <ChartCard
                  title={t('Température moyenne')}
                  side="24 h"
                  head={[t('Heure'), '°C']}
                  rows={o.climate.map((e: Row) => [date(e.at, { hour: '2-digit', minute: '2-digit' }), n(e.temp, 1)])}
                >
                  <Lines
                    min={15}
                    labels={o.climate.map((e: Row) => date(e.at, { hour: '2-digit', minute: '2-digit' }))}
                    series={[{ name: t('Température'), color: C[1], values: o.climate.map((e: Row) => +e.temp) }]}
                    format={v => n(v, 1) + '°'}
                  />
                </ChartCard>
                <ChartCard
                  title={t('Morts par jour')}
                  side={t('30 jours')}
                  head={[t('Jour'), t('Morts')]}
                  rows={o.deaths.map((e: Row) => [date(e.day, D), n(e.n)])}
                >
                  <Bars
                    data={o.deaths.map((e: Row) => ({ label: date(e.day, { day: 'numeric' }), value: +e.n }))}
                    format={v => n(v, 1)}
                  />
                </ChartCard>
              </div>
            </div>
            <div className="stack">
              <Card
                title={t('Cette semaine')}
                side={
                  <Link className="btn sm ghost" href="/ferme/planning">
                    {t('Planning')}
                  </Link>
                }
              >
                <div className="row">
                  <Ring done={+o.tasks.done} total={+o.tasks.total} label={t('tâches faites')} />
                  <p className="muted">
                    {+o.tasks.total - +o.tasks.done > 0
                      ? t('Il reste {n} tâches cette semaine.', { n: +o.tasks.total - +o.tasks.done })
                      : t('Tout est fait pour cette semaine.')}
                  </p>
                </div>
              </Card>
              <Card title={t('Alertes')}>
                {o.alerts.length ? (
                  <ul className="list">
                    {o.alerts.slice(0, 6).map((a: Row) => (
                      <li key={a.id}>
                        <div className="grow">
                          <b>{t(a.title)}</b>
                          <p className="small muted">
                            {a.room && a.room + ' · '}
                            {t(a.detail)}
                          </p>
                        </div>
                        <Tag k={a.level} />
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>{t('Aucune alerte. Tout va bien.')}</Empty>
                )}
              </Card>
              {o.low.length > 0 && (
                <Card
                  title={t('Stock bas')}
                  side={
                    <Link className="btn sm ghost" href="/stock">
                      {t('Stock')}
                    </Link>
                  }
                >
                  <ul className="list num">
                    {o.low.map((i: Row) => (
                      <li key={i.id}>
                        <span className="grow">{t(i.name)}</span>
                        <b>
                          {n(i.qty, 1)} {t(i.unit)}
                        </b>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          </div>
        </div>
      )}
    </Shell>
  )
}
