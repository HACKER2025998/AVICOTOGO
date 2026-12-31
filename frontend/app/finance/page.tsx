'use client'
/** Vue d'ensemble des finances : chiffre d'affaires, dépenses, budgets. */
import Link from 'next/link'
import { useState } from 'react'
import { Bars, C, ChartCard, Lines } from '@/components/charts'
import Shell from '@/components/Shell'
import { Card, Empty, Loading, Stat, Tabs } from '@/components/ui'
import { useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
export default function Finance() {
  const { t, n, money, date, lang } = useI18n(),
    { data: o, error } = useApi<Row>('/finance/summary', 60),
    [span, setSpan] = useState<'days' | 'months'>('days')
  const short = (v: number) =>
    new Intl.NumberFormat(lang === 'en' ? 'en' : 'fr', { notation: 'compact', maximumFractionDigits: 1 }).format(v)
  if (error || !o) return <Shell title="Finances">{error ? <Empty>{t(error.message)}</Empty> : <Loading />}</Shell>
  const m = o.month,
    up = +m.prev_income ? Math.round((+m.income / +m.prev_income - 1) * 100) : null,
    rows: Row[] = o[span],
    lab = (r: Row) =>
      span === 'days' ? date(r.day, { day: 'numeric', month: 'short' }) : date(r.month, { month: 'short' }),
    cats = (d: string) => {
      const l = o.categories.filter((c: Row) => c.direction === d),
        max = Math.max(1, ...l.map((c: Row) => +c.amount))
      return l.map((c: Row) => (
        <li key={c.category} style={{ display: 'block' }}>
          <div className="row between">
            <span>{t(label(c.category))}</span>
            <b className="num">{money(c.amount)}</b>
          </div>
          <div className="meter" style={{ marginTop: 6 }}>
            <i style={{ width: `${(+c.amount / max) * 100}%`, background: d === 'IN' ? C[2] : C[1] }} />
          </div>
        </li>
      ))
    }
  return (
    <Shell title="Finances">
      <div className="stack">
        <div className="fit" style={{ ['--min' as string]: '165px' }}>
          <Stat
            className="dark"
            name={t('Chiffre d’affaires du mois')}
            value={n(m.income)}
            sub={<>FCFA{up !== null && ` · ${up > 0 ? '+' : ''}${up} % ${t('par rapport au mois dernier')}`}</>}
          />
          <Stat name={t('Dépenses du mois')} value={n(m.expense)} sub="FCFA" />
          <Stat name={t('Résultat du mois')} value={n(+m.income - +m.expense)} sub="FCFA" />
          <Stat name={t('Solde total')} value={n(o.balance)} sub="FCFA" />
        </div>
        <div className="cols stack">
          <div className="stack">
            <Tabs
              value={span}
              onChange={setSpan}
              items={[
                ['days', t('30 jours')],
                ['months', t('12 mois')],
              ]}
            />
            <ChartCard
              title={t('Entrées et dépenses')}
              side="FCFA"
              head={[t('Période'), t('Entrées'), t('Dépenses')]}
              rows={rows.map(r => [lab(r), n(r.income), n(r.expense)])}
            >
              <Lines
                height={210}
                labels={rows.map(lab)}
                format={short}
                series={[
                  { name: t('Entrées'), color: C[2], values: rows.map(r => +r.income) },
                  { name: t('Dépenses'), color: C[1], values: rows.map(r => +r.expense) },
                ]}
              />
            </ChartCard>
            <ChartCard
              title={t('Chiffre d’affaires')}
              side={t('12 mois')}
              head={[t('Mois'), 'FCFA']}
              rows={o.months.map((r: Row) => [date(r.month, { month: 'long', year: 'numeric' }), n(r.income)])}
            >
              <Bars
                data={o.months.map((r: Row) => ({ label: date(r.month, { month: 'short' }), value: +r.income }))}
                format={short}
                highlight={11}
              />
            </ChartCard>
          </div>
          <div className="stack">
            <Card title={t('Aujourd’hui')}>
              <ul className="list num">
                <li>
                  <span className="grow">{t('Entrées')}</span>
                  <b>{money(o.today.income)}</b>
                </li>
                <li>
                  <span className="grow">{t('dont espèces')}</span>
                  <b>{money(o.today.cash)}</b>
                </li>
                <li>
                  <span className="grow">{t('Dépenses')}</span>
                  <b>{money(o.today.expense)}</b>
                </li>
              </ul>
            </Card>
            <Card
              title={t('Budget du mois')}
              side={
                <Link className="btn sm ghost" href="/finance/journal">
                  {t('Voir')}
                </Link>
              }
            >
              {o.budgets.length ? (
                <ul className="list">
                  {o.budgets.map((b: Row) => {
                    const p = +b.amount ? (+b.spent / +b.amount) * 100 : 0
                    return (
                      <li key={b.id} style={{ display: 'block' }}>
                        <div className="row between">
                          <b>{t(label(b.category))}</b>
                          <span className={'tag ' + (p > 100 ? 'bad' : p > 85 ? 'warn' : 'ok')}>{n(p)} %</span>
                        </div>
                        <p className="small muted num">
                          {money(b.spent)} / {money(b.amount)}
                        </p>
                        <div className="meter" style={{ marginTop: 6 }}>
                          <i style={{ width: Math.min(100, p) + '%', background: p > 100 ? '#c8321f' : '#8fd95a' }} />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <Empty>{t('Aucun budget ce mois-ci.')}</Empty>
              )}
            </Card>
            <Card title={t('Entrées du mois')}>
              <ul className="list">{cats('IN')}</ul>
            </Card>
            <Card title={t('Dépenses du mois')}>
              <ul className="list">{cats('OUT')}</ul>
            </Card>
          </div>
        </div>
      </div>
    </Shell>
  )
}
