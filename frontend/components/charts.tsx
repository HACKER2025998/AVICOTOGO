'use client'
/** Graphiques dessinés en SVG, sans bibliothèque. Chacun s'accompagne d'un tableau des chiffres. */
import { Table2 } from 'lucide-react'
import { useCallback, useId, useState, type ReactNode } from 'react'
import { useI18n } from '@/lib/i18n'

/** Palette vérifiée pour les daltoniens (ordre fixe). */
export const C = ['#2f8fb5', '#d98a1f', '#3f7a12', '#8a5bb5']

/** Carte de graphique : titre, unité, et les mêmes chiffres en tableau. */
export function ChartCard({
  title,
  side,
  head,
  rows,
  children,
  tint = true,
}: {
  title: string
  side?: ReactNode
  head: string[]
  rows: ReactNode[][]
  children: ReactNode
  tint?: boolean
}) {
  const [table, setTable] = useState(false)
  const { t } = useI18n()
  return (
    <section className={'card ' + (tint ? 'tint' : '')}>
      <header>
        <h3>{title}</h3>
        <div className="row tight">
          <span className="small muted">{side}</span>
          <button
            className="icon-btn flat"
            aria-pressed={table}
            aria-label={t('Voir les chiffres')}
            title={t('Voir les chiffres')}
            onClick={() => setTable(!table)}
          >
            <Table2 size={18} />
          </button>
        </div>
      </header>
      {table ? (
        <div className="scroll" style={{ maxHeight: 260, overflowY: 'auto' }}>
          <table className="table num">
            <thead>
              <tr>
                {head.map((h, i) => (
                  <th key={i} className={i ? 'right' : ''}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {r.map((c, j) => (
                    <td key={j} className={j ? 'right' : ''}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </section>
  )
}
// Arrondit le haut de l'axe à un nombre facile à lire (1 340 → 1 500).
const nice = (v: number) => {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return [1, 1.5, 2, 3, 4, 5, 6, 8, 10].map(k => k * p).find(k => k >= v)!
}
/** Largeur réelle du graphique : le texte garde la même taille sur téléphone et sur grand écran. */
function useWidth() {
  const [w, set] = useState(340)
  const ref = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const o = new ResizeObserver(e => set(Math.max(240, Math.round(e[0].contentRect.width))))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [w, ref] as const
}

/** Barres sur fond hachuré ; la plus haute ressort, avec sa valeur. */
export function Bars({
  data,
  format,
  height = 170,
  highlight,
}: {
  data: { label: string; value: number }[]
  format: (n: number) => string
  height?: number
  highlight?: number
}) {
  const [W, ref] = useWidth(),
    id = useId()
  const [hover, setHover] = useState<number | null>(null)
  const max = nice(Math.max(0, ...data.map(d => d.value))),
    top =
      data.length && Math.max(...data.map(d => d.value)) > 0
        ? data.reduce((b, d, i) => (d.value > data[b].value ? i : b), 0)
        : -1
  const x0 = 46,
    y0 = 26,
    h = height - 48,
    step = (W - x0) / Math.max(1, data.length),
    w = Math.min(24, step * 0.68),
    on = hover ?? highlight ?? top,
    y = (v: number) => y0 + h - (v / max) * h,
    every = Math.ceil(data.length / Math.max(6, (W - x0) / 38))
  return (
    <div ref={ref} className="chart" onPointerLeave={() => setHover(null)}>
      <svg
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label={data.map(d => `${d.label} : ${format(d.value)}`).join(', ')}
      >
        <defs>
          <pattern id={id} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="1" height="5" fill="#1f2b1626" />
          </pattern>
        </defs>
        {[0, max / 2, max].map(v => (
          <text key={v} x="0" y={y(v) + 4}>
            {format(v)}
          </text>
        ))}
        {data.map((d, i) => {
          const x = x0 + step * i + (step - w) / 2,
            r = Math.min(6, w / 2)
          return (
            <g key={i} onPointerEnter={() => setHover(i)} onPointerDown={() => setHover(i)}>
              <rect x={x0 + step * i} y={y0} width={step} height={h + 22} fill="transparent" />
              <rect x={x} y={y0} width={w} height={h} rx={r} fill={`url(#${id})`} />
              {d.value > 0 && (
                <rect
                  x={x}
                  y={Math.min(y(d.value), y0 + h - 4)}
                  width={w}
                  height={Math.max(4, h - (y(d.value) - y0))}
                  rx={r}
                  fill={i === on ? '#5fcf0a' : '#b4e88a'}
                />
              )}
              {(i % every === 0 || i === on) && !(on !== i && Math.abs(on - i) < every && on % every !== 0) && (
                <text
                  x={x + w / 2}
                  y={height - 5}
                  textAnchor="middle"
                  style={i === on ? { fontWeight: 700, fill: '#1a2413' } : undefined}
                >
                  {d.label}
                </text>
              )}
            </g>
          )
        })}
      </svg>
      {on >= 0 && data[on] && (
        <div
          className="tip num"
          style={{
            left: `clamp(56px, ${((x0 + step * (on + 0.5)) / W) * 100}%, calc(100% - 56px))`,
            top: `${((y(data[on].value) - 5) / height) * 100}%`,
          }}
        >
          {data[on].label} · {format(data[on].value)}
        </div>
      )}
    </div>
  )
}

/** Courbes sur une seule échelle, avec repère au survol. */
export function Lines({
  labels,
  series,
  format,
  height = 180,
  min,
}: {
  labels: string[]
  series: { name: string; color: string; values: number[] }[]
  format: (n: number) => string
  height?: number
  min?: number
}) {
  const [W, ref] = useWidth(),
    [at, setAt] = useState<number | null>(null)
  const all = series.flatMap(s => s.values),
    hi = Math.max(...all, 0),
    lo = min ?? 0,
    max = min === undefined ? nice(hi) : Math.ceil(hi + 1),
    n = labels.length
  if (!n) return null
  const x0 = 48,
    h = height - 40,
    x = (i: number) => x0 + (n < 2 ? 0 : (i / (n - 1)) * (W - x0 - 8)),
    y = (v: number) => 12 + h - ((v - lo) / (max - lo || 1)) * h
  const path = (v: number[]) =>
    v
      .map((p, i) => {
        if (!i) return `M${x(0)} ${y(p)}`
        const c = (x(i) + x(i - 1)) / 2
        return `C${c} ${y(v[i - 1])} ${c} ${y(p)} ${x(i)} ${y(p)}`
      })
      .join('')
  const k = at ?? n - 1
  return (
    <div ref={ref} className="chart">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        role="img"
        aria-label={series.map(s => `${s.name} : ${format(s.values[n - 1])}`).join(', ')}
        onPointerLeave={() => setAt(null)}
        onPointerMove={e => {
          const b = e.currentTarget.getBoundingClientRect()
          setAt(
            Math.max(
              0,
              Math.min(n - 1, Math.round(((((e.clientX - b.left) / b.width) * W - x0) / (W - x0 - 8)) * (n - 1))),
            ),
          )
        }}
      >
        {[lo, (lo + max) / 2, max].map(v => (
          <g key={v}>
            <line x1={x0} x2={W} y1={y(v)} y2={y(v)} stroke="#1f2b1614" />
            <text x="0" y={y(v) + 4}>
              {format(v)}
            </text>
          </g>
        ))}
        {at !== null && <line x1={x(k)} x2={x(k)} y1="12" y2={12 + h} stroke="#1f2b1655" />}
        {series.map(s => (
          <g key={s.name}>
            <path d={path(s.values)} fill="none" stroke={s.color} strokeWidth="2.2" strokeLinecap="round" />
            <circle cx={x(k)} cy={y(s.values[k])} r="4.5" fill={s.color} stroke="#fff" strokeWidth="2" />
          </g>
        ))}
        {[0, Math.floor((n - 1) / 2), n - 1]
          .filter((v, i, a) => a.indexOf(v) === i)
          .map((i, j, a) => (
            <text
              key={i}
              x={x(i)}
              y={height - 5}
              textAnchor={j === 0 ? 'start' : j === a.length - 1 ? 'end' : 'middle'}
            >
              {labels[i]}
            </text>
          ))}
      </svg>
      <div className="legend num">
        <span className="muted">{labels[k]}</span>
        {series.map(s => (
          <span key={s.name}>
            <i style={{ background: s.color }} />
            {s.name} <b>{format(s.values[k])}</b>
          </span>
        ))}
      </div>
    </div>
  )
}

/** Anneau en segments : part accomplie. */
export function Ring({
  done,
  total,
  label,
  size = 118,
}: {
  done: number
  total: number
  label: string
  size?: number
}) {
  const n = Math.min(12, Math.max(1, total)),
    on = total ? Math.round((done / total) * n) : 0,
    r = 42,
    c = 2 * Math.PI * r,
    seg = c / n
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${done}/${total} ${label}`}
      style={{ flex: 'none' }}
    >
      {Array.from({ length: n }, (_, i) => (
        <circle
          key={i}
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={i < on ? '#3f7a12' : '#dde2d3'}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${Math.max(0.1, seg - (n > 1 ? 13 : 0))} ${c}`}
          transform={`rotate(${-90 + (i * 360) / n + (n > 1 ? 9 : 0)} 50 50)`}
        />
      ))}
      <text
        x="50"
        y="53"
        textAnchor="middle"
        style={{ fontSize: 23, fontWeight: 500, fill: '#1a2413', letterSpacing: '-1px' }}
      >
        {done}/{total}
      </text>
      <text x="50" y="66" textAnchor="middle" style={{ fontSize: 8.5, fill: '#56634d' }}>
        {label}
      </text>
    </svg>
  )
}

/** Points par relevé : couleur selon le seuil, toujours avec la ligne de seuil. */
export function Dots({
  data,
  limit,
  format,
}: {
  data: { label: string; value: number }[]
  limit: number
  format: (n: number) => string
}) {
  const [W, ref] = useWidth(),
    [at, setAt] = useState<number | null>(null)
  const H = 170,
    x = (i: number) => 8 + (i / Math.max(1, data.length - 1)) * (W - 16),
    y = (v: number) => 10 + (1 - v / 100) * (H - 38)
  return (
    <div ref={ref} className="chart" onPointerLeave={() => setAt(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={data.map(d => `${d.label} : ${d.value}`).join(', ')}>
        {[25, 50, 75, 100].map(v => (
          <line key={v} x1="0" x2={W} y1={y(v)} y2={y(v)} stroke="#1f2b1612" />
        ))}
        <line x1="0" x2={W} y1={y(limit)} y2={y(limit)} stroke="#c8321f" strokeWidth="1.3" />
        <text x={W} y={y(limit) - 4} textAnchor="end" style={{ fill: '#9c2010' }}>
          {limit}
        </text>
        {data.map((d, i) => (
          <g key={i} onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}>
            <rect x={x(i) - W / data.length / 2} width={W / data.length} y="0" height={H} fill="transparent" />
            <circle
              cx={x(i)}
              cy={y(d.value)}
              r={at === i ? 6 : 4.3}
              fill={d.value < limit ? '#c8321f' : d.value < limit + 15 ? '#d98a1f' : '#3f7a12'}
              stroke="#f4f6ee"
              strokeWidth="1.5"
            />
          </g>
        ))}
        {data.length > 0 && (
          <>
            <text x="0" y={H - 3}>
              {data[0].label}
            </text>
            <text x={W} y={H - 3} textAnchor="end">
              {data[data.length - 1].label}
            </text>
          </>
        )}
      </svg>
      {at !== null && data[at] && (
        <div
          className="tip num"
          style={{
            left: `clamp(50px, ${(x(at) / W) * 100}%, calc(100% - 50px))`,
            top: `${((y(data[at].value) - 8) / H) * 100}%`,
          }}
        >
          {data[at].label} · {format(data[at].value)}
        </div>
      )}
    </div>
  )
}

/** Radar : état du sol contre la zone idéale. */
export function Radar({ axes, ideal = 75 }: { axes: { name: string; value: number }[]; ideal?: number }) {
  const { t } = useI18n(),
    R = 74,
    p = (v: number, i: number) => {
      const a = -Math.PI / 2 + (i / axes.length) * 2 * Math.PI
      return [130 + (Math.cos(a) * R * v) / 100, 100 + (Math.sin(a) * R * v) / 100]
    },
    poly = (f: (i: number) => number) =>
      axes
        .map((_, i) =>
          p(f(i), i)
            .map(v => v.toFixed(1))
            .join(','),
        )
        .join(' ')
  return (
    <div className="chart">
      <svg
        viewBox="0 0 260 200"
        style={{ maxWidth: 320, margin: 'auto' }}
        role="img"
        aria-label={axes.map(a => `${a.name} : ${a.value}`).join(', ')}
      >
        <polygon points={poly(() => 100)} fill="none" stroke="#1f2b1622" />
        {axes.map((a, i) => (
          <line key={i} x1="130" y1="100" x2={p(100, i)[0]} y2={p(100, i)[1]} stroke="#1f2b1614" />
        ))}
        <polygon points={poly(i => axes[i].value)} fill="#a9ea78b0" stroke="#3f7a12" strokeWidth="1.8" />
        <polygon points={poly(() => ideal)} fill="none" stroke="#1f2b16" strokeWidth="1.2" strokeDasharray="4 3" />
        {axes.map((a, i) => {
          const [x, y] = p(a.value, i),
            [lx, ly] = p(121, i)
          return (
            <g key={i}>
              <circle cx={x} cy={y} r="3.6" fill="#1f2b16" stroke="#fff" strokeWidth="1.4" />
              <text x={lx} y={ly + 4} textAnchor={Math.abs(lx - 130) < 8 ? 'middle' : lx > 130 ? 'start' : 'end'}>
                {a.name}
              </text>
            </g>
          )
        })}
      </svg>
      <div className="legend">
        <span>
          <i style={{ background: '#8fd95a' }} />
          {t('Actuel')}
        </span>
        <span>
          <i style={{ background: '#1f2b16', height: 2, width: 16, verticalAlign: 'middle' }} />
          {t('Zone idéale')}
        </span>
      </div>
    </div>
  )
}
