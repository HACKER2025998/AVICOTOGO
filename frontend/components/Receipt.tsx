'use client'
/** Reçu de caisse et son impression. */
import { Printer } from 'lucide-react'
import type { Row } from '@/lib/api'
import { useI18n } from '@/lib/i18n'
import { label } from '@/lib/labels'
import { useSession } from './Session'
/** Reçu au format des imprimantes de caisse (80 mm), imprimé seul grâce à une petite fenêtre dédiée. */
export default function Receipt({ s }: { s: Row }) {
  const { t, n, date } = useI18n(),
    { config } = useSession()
  // On imprime une page cachée qui ne contient que le reçu : ni menu, ni couleurs, 72 mm de large.
  const print = () => {
    const el = document.getElementById('receipt')
    if (!el) return
    const f = document.createElement('iframe')
    f.style.cssText = 'position:fixed;width:0;height:0;border:0'
    document.body.append(f)
    const d = f.contentDocument!
    d.head.innerHTML =
      '<style>@page{margin:4mm}body{font:12px/1.45 Arial,sans-serif;margin:0;width:72mm;color:#000}hr{border:0;border-top:1px dashed #000}img{width:20mm}p{margin:2px 0}.row{display:flex;justify-content:space-between;gap:8px}.c{text-align:center}.b{font-weight:700;font-size:15px}</style>'
    d.body.innerHTML = el.innerHTML
    const img = d.querySelector('img'),
      go = () => {
        f.contentWindow!.focus()
        f.contentWindow!.print()
        setTimeout(() => f.remove(), 60000)
      }
    img && !img.complete ? (img.onload = img.onerror = go) : go()
  }
  return (
    <div className="stack">
      <div className="receipt" id="receipt">
        <div className="c" style={{ textAlign: 'center' }}>
          <img src="/logo.svg" alt="" style={{ width: 74, margin: '0 auto 4px' }} />
          <p className="b">
            <b>{config?.farm_name ?? 'AVICOTOGO'}</b>
          </p>
          <p>{config?.farm_address}</p>
          {config?.farm_phone && <p>{config.farm_phone}</p>}
        </div>
        <hr />
        <p>
          {t('Reçu')} <b>{s.receipt_no}</b>
        </p>
        <p>{date(s.at, { dateStyle: 'medium', timeStyle: 'short' })}</p>
        <p>
          {t('Caisse')} : {s.user_name}
        </p>
        {s.customer && (
          <p>
            {t('Client')} : {s.customer}
          </p>
        )}
        <hr />
        {s.lines.map((l: Row, i: number) => (
          <div key={i}>
            <p>{t(l.name)}</p>
            <p className="row between num">
              <span>
                {n(l.qty)} × {n(l.price)}
              </span>
              <span>{n(l.qty * l.price)}</span>
            </p>
          </div>
        ))}
        <hr />
        <p className="row between b num" style={{ fontSize: 18 }}>
          <b>{t('Total')}</b>
          <b>{n(s.total)} FCFA</b>
        </p>
        <p className="row between">
          <span>{t('Paiement')}</span>
          <span>{t(label(s.method))}</span>
        </p>
        {s.given > 0 && s.method === 'ESPECES' && (
          <>
            <p className="row between num">
              <span>{t('Reçu du client')}</span>
              <span>{n(s.given)}</span>
            </p>
            <p className="row between num">
              <span>{t('Monnaie rendue')}</span>
              <span>{n(s.given - s.total)}</span>
            </p>
          </>
        )}
        <hr />
        <p className="c" style={{ textAlign: 'center' }}>
          {t('Merci et à bientôt !')}
        </p>
      </div>
      <button className="btn lime full" onClick={print}>
        <Printer size={19} />
        {t('Imprimer le reçu')}
      </button>
    </div>
  )
}
