// Dependency-free SVG charts. Server-renderable, responsive (viewBox), colour-blind-safe pairings + text labels.
const C = { up: '#16a34a', slow: '#d97706', down: '#dc2626', line: '#2563eb', alt: '#7c3aed', grid: '#8884', text: '#888' }
const W = 480
const fmt = (n: number) => (Math.abs(n) >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : Number.isInteger(n) ? String(n) : n.toFixed(2))
const Empty = ({ h }: { h: number }) => <div className="empty" style={{ height: h }}>No data yet</div>

export const LineChart = ({ title, data, height = 170, color = C.line, unit = '', prefix = '' }: { title: string; data: { x: string; y: number }[]; height?: number; color?: string; unit?: string; prefix?: string }) => {
  if (!data.length) return <figure className="chart"><figcaption>{title}</figcaption><Empty h={height} /></figure>
  const pad = { l: 50, r: 8, t: 8, b: 22 }, iw = W - pad.l - pad.r, ih = height - pad.t - pad.b
  const max = Math.max(...data.map(d => d.y), 1e-9), min = Math.min(0, ...data.map(d => d.y))
  const px = (i: number) => pad.l + (data.length === 1 ? iw / 2 : (i / (data.length - 1)) * iw), py = (y: number) => pad.t + ih - ((y - min) / (max - min || 1)) * ih
  const pts = data.map((d, i) => `${px(i)},${py(d.y)}`).join(' ')
  return (
    <figure className="chart"><figcaption>{title}</figcaption>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={`${title}: latest ${prefix}${fmt(data.at(-1)!.y)}${unit}`}>
        {[0, 0.5, 1].map(t => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={pad.t + ih * t} y2={pad.t + ih * t} stroke={C.grid} /><text x={pad.l - 6} y={pad.t + ih * t + 4} textAnchor="end" fontSize="12" fill={C.text}>{prefix}{fmt(max - (max - min) * t)}{unit}</text></g>)}
        <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
        {data.length <= 40 && data.map((d, i) => <circle key={i} cx={px(i)} cy={py(d.y)} r="2.5" fill={color}><title>{`${d.x}: ${fmt(d.y)}${unit}`}</title></circle>)}
        <text x={pad.l} y={height - 6} fontSize="12" fill={C.text}>{data[0].x.slice(5, 16).replace('T', ' ')}</text>
        <text x={W - pad.r} y={height - 6} fontSize="12" fill={C.text} textAnchor="end">{data.at(-1)!.x.slice(5, 16).replace('T', ' ')}</text>
      </svg></figure>)
}

/** Stacked bars: value (good) + value2 (bad, red). */
export const BarChart = ({ title, data, height = 170, goodLabel = 'ok', badLabel = 'failed', goodColor = C.line }: { title: string; data: { label: string; value: number; value2?: number }[]; height?: number; goodLabel?: string; badLabel?: string; goodColor?: string }) => {
  if (!data.length) return <figure className="chart"><figcaption>{title}</figcaption><Empty h={height} /></figure>
  const pad = { l: 50, r: 8, t: 8, b: 22 }, iw = W - pad.l - pad.r, ih = height - pad.t - pad.b
  const max = Math.max(...data.map(d => d.value + (d.value2 ?? 0)), 1), bw = Math.min(40, iw / data.length - 4)
  return (
    <figure className="chart"><figcaption>{title} <span className="legend"><i style={{ background: goodColor }} />{goodLabel} <i style={{ background: C.down }} />{badLabel}</span></figcaption>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title}>
        {[0, 0.5, 1].map(t => <g key={t}><line x1={pad.l} x2={W - pad.r} y1={pad.t + ih * t} y2={pad.t + ih * t} stroke={C.grid} /><text x={pad.l - 6} y={pad.t + ih * t + 4} textAnchor="end" fontSize="12" fill={C.text}>{max >= 5 ? new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.round(max * (1 - t))) : fmt(max * (1 - t))}</text></g>)}
        {data.map((d, i) => { const x = pad.l + (i + 0.5) * (iw / data.length) - bw / 2, h1 = (d.value / max) * ih, h2 = ((d.value2 ?? 0) / max) * ih
          return <g key={i}><rect x={x} y={pad.t + ih - h1} width={bw} height={h1} fill={goodColor}><title>{`${d.label}: ${d.value} ${goodLabel}`}</title></rect><rect x={x} y={pad.t + ih - h1 - h2} width={bw} height={h2} fill={C.down}><title>{`${d.label}: ${d.value2 ?? 0} ${badLabel}`}</title></rect>
            {(data.length <= 8 || i % Math.ceil(data.length / 6) === 0) && <text x={x + bw / 2} y={height - 6} fontSize="12" fill={C.text} textAnchor="middle">{/^\d{4}-\d\d-\d\d/.test(d.label) ? d.label.slice(5) : d.label}</text>}</g> })}
      </svg></figure>)
}

export const StatusStrip = ({ cells, label }: { cells: { status: 'up' | 'slow' | 'down' | 'none' | string; title: string }[]; label: string }) => (
  <div className="strip" role="img" aria-label={label}>{cells.length ? cells.map((c, i) => <span key={i} title={c.title} style={{ background: c.status === 'none' ? '#8884' : (C as any)[c.status] ?? '#8884' }} />) : <em className="muted">No checks yet</em>}</div>
)
export const Dot = ({ status }: { status: string }) => <span className={`dot ${status}`} aria-label={status} />
