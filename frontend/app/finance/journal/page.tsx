'use client'
/** Journal comptable du mois, export pour tableur et budgets. */
import { Download, Plus } from 'lucide-react'
import { useState } from 'react'
import Shell, { useCanWrite } from '@/components/Shell'
import { Card, Empty, Field, Form, Loading, Sheet, Tabs, useToast } from '@/components/ui'
import { api, useApi, type Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
const CATS = [
  'ALIMENTATION',
  'SALAIRES',
  'SANTE',
  'ENERGIE',
  'ENTRETIEN',
  'TRANSPORT',
  'ACHAT ANIMAUX',
  'INTRANTS',
  'VENTE DIRECTE',
  'APPORT',
  'AUTRE',
]
export default function Journal() {
  const { t, money, n, date } = useI18n(),
    write = useCanWrite(),
    toast = useToast(),
    now = new Date(),
    [month, setMonth] = useState(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`),
    [tab, setTab] = useState<'ledger' | 'budget'>('ledger'),
    [open, setOpen] = useState<'IN' | 'OUT' | 'budget' | null>(null)
  const [y, m] = month.split('-').map(Number),
    last = new Date(y, m, 0).getDate(),
    { data, reload, error } = useApi<Row[]>(`/finance/ledger?from=${month}-01&to=${month}-${last}`),
    { data: bud, reload: re2 } = useApi<Row[]>(`/finance/budgets?month=${month}-01`),
    sum = (d: string) => (data ?? []).filter(l => l.direction === d).reduce((s, l) => s + +l.amount, 0)
  // Fichier lisible par Excel. Un texte commençant par = + - @ est neutralisé, sinon le tableur l'exécuterait.
  const csv = () => {
    const q = (v: any) => {
        let s = String(v ?? '')
        if (/^[=+\-@\t]/.test(s)) s = "'" + s
        return `"${s.replaceAll('"', '""')}"`
      },
      b = new Blob(
        [
          '\ufeff' +
            [
              ['Date', 'Sens', 'Catégorie', 'Libellé', 'Montant', 'Moyen', 'Référence', 'Par'],
              ...data!.map(l => [
                l.at,
                l.direction === 'IN' ? 'Entrée' : 'Sortie',
                l.category,
                l.label,
                l.amount,
                label(l.method),
                l.ref,
                l.user_name,
              ]),
            ]
              .map(r => r.map(q).join(';'))
              .join('\r\n'),
        ],
        { type: 'text/csv' },
      ),
      a = document.createElement('a')
    a.href = URL.createObjectURL(b)
    a.download = `journal-${month}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  const cats = (
    <datalist id="cats">
      {CATS.map(c => (
        <option key={c} value={c} />
      ))}
    </datalist>
  )
  return (
    <Shell title="Journal et budget">
      {error ? (
        <Empty>{t(error.message)}</Empty>
      ) : (
        <div className="stack">
          <div className="row wrap">
            {write && (
              <>
                <button className="btn lime" onClick={() => setOpen('IN')}>
                  <Plus size={18} />
                  {t('Entrée d’argent')}
                </button>
                <button className="btn" onClick={() => setOpen('OUT')}>
                  <Plus size={18} />
                  {t('Dépense')}
                </button>
              </>
            )}
            <input
              className="input"
              style={{ width: 'auto' }}
              type="month"
              value={month}
              max={`${now.getFullYear() + 1}-12`}
              onChange={e => e.target.value && setMonth(e.target.value)}
              aria-label={t('Mois')}
            />
            {!!data?.length && (
              <button className="btn ghost" onClick={csv}>
                <Download size={18} />
                {t('Exporter')}
              </button>
            )}
          </div>
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              ['ledger', t('Journal')],
              ['budget', t('Budget')],
            ]}
          />
          {!data ? (
            <Loading />
          ) : tab === 'ledger' ? (
            <>
              <div className="two">
                <Card className="stat">
                  <span className="small muted">{t('Entrées')}</span>
                  <b className="num">{n(sum('IN'))}</b>
                </Card>
                <Card className="stat">
                  <span className="small muted">{t('Dépenses')}</span>
                  <b className="num">{n(sum('OUT'))}</b>
                </Card>
              </div>
              <Card>
                {data.length ? (
                  <ul className="list">
                    {data.map(l => (
                      <li key={l.id}>
                        <div className="grow">
                          <b>{t(l.label)}</b>
                          <p className="small muted">
                            {t(label(l.category))} · {t(label(l.method))} · {t(l.user_name)} · {date(l.at)}
                          </p>
                        </div>
                        <b
                          className="num"
                          style={{ color: l.direction === 'IN' ? 'var(--leaf)' : '#9c2010', whiteSpace: 'nowrap' }}
                        >
                          {l.direction === 'IN' ? '+' : '−'}
                          {money(l.amount)}
                        </b>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Empty>{t('Aucune écriture ce mois-ci.')}</Empty>
                )}
              </Card>
            </>
          ) : (
            <Card
              title={t('Budget du mois')}
              side={
                write && (
                  <button className="btn sm" onClick={() => setOpen('budget')}>
                    {t('Fixer un budget')}
                  </button>
                )
              }
            >
              {bud?.length ? (
                <ul className="list">
                  {bud.map(b => {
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
          )}
          {open && open !== 'budget' && (
            <Sheet title={t(open === 'IN' ? 'Entrée d’argent' : 'Dépense')} onClose={() => setOpen(null)}>
              <Form
                tone="lime"
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api('/finance/ledger', 'POST', { ...v, direction: open })
                  setOpen(null)
                  toast('Enregistré')
                  await Promise.all([reload(), re2()])
                }}
              >
                {cats}
                <Field name={t('Montant') + ' (FCFA)'}>
                  <input name="amount" type="number" inputMode="numeric" min={1} required />
                </Field>
                <Field name={t('Catégorie')}>
                  <input name="category" list="cats" required maxLength={40} />
                </Field>
                <Field name={t('Libellé')}>
                  <input name="label" required maxLength={160} />
                </Field>
                <Field name={t('Paiement')}>
                  <select name="method">
                    {['ESPECES', 'MOBILE', 'VIREMENT'].map(k => (
                      <option key={k} value={k}>
                        {t(label(k))}
                      </option>
                    ))}
                  </select>
                </Field>
              </Form>
            </Sheet>
          )}
          {open === 'budget' && (
            <Sheet title={t('Fixer un budget')} onClose={() => setOpen(null)}>
              <Form
                submit={t('Enregistrer')}
                onSave={async v => {
                  await api('/finance/budgets', 'POST', { ...v, month: month + '-01' })
                  setOpen(null)
                  toast('Enregistré')
                  await re2()
                }}
              >
                {cats}
                <Field name={t('Catégorie')}>
                  <input name="category" list="cats" required maxLength={40} />
                </Field>
                <Field name={t('Montant') + ' (FCFA)'}>
                  <input name="amount" type="number" inputMode="numeric" min={0} required />
                </Field>
              </Form>
            </Sheet>
          )}
        </div>
      )}
    </Shell>
  )
}
