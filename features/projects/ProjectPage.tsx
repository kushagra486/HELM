import { AutoRecoverToggle, AddSecretForm, HealthForm } from '@/features/projects/forms'
import { notFound } from 'next/navigation'
import { makeHub } from '@/lib/server'
import { ingestToken } from '@/lib/ingest'
import { uptimeStats, checksByHour, groupErrors, usageByDay, countByDay, type Ev } from '@/lib/analysis'
import { getAdapter } from '@/lib/providers'
import { LineChart, BarChart, StatusStrip, Dot } from '@/components/charts'

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; const { store, hub } = makeHub()
  const p = await store.getProject(id); if (!p) notFound()
  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const [checks, incidents, secrets, log, events, host] = await Promise.all([store.recentChecks(id, 2016), store.listIncidents(id), hub.listSecrets(id), store.listLog(id), store.listEvents({ projectId: id, since }), p.hostAccountId ? store.getAccount(p.hostAccountId) : undefined])
  const keyEvents = await store.listEvents({ projectId: id, kind: 'keycheck', limit: 200 })
  const statusOf = (sid: string) => keyEvents.filter(e => e.secretId === sid).at(-1)?.data.status ?? 'unchecked'
  const ev = events as Ev[]; const hourly = checksByHour(checks); const up = uptimeStats(checks)
  const errs = groupErrors(ev), usage = usageByDay(ev), errDays = countByDay(ev.filter(e => e.kind === 'error'))
  const hub_url = process.env.HUB_URL ?? 'https://YOUR-HUB'
  return (<>
    <h1><Dot status={incidents.some(i => !i.resolvedAt) ? 'down' : checks.at(-1)?.status ?? 'none'} />{p.name}</h1>
    <p className="muted"><a href={p.url}>{p.url}</a> · host: {host?.label ?? 'manual'}</p>
    <div className="tiles"><div className="card tile"><b>{up.pct ?? '—'}%</b><span className="muted">uptime (7d)</span></div><div className="card tile"><b>{up.avgLatency ?? '—'} ms</b><span className="muted">avg latency</span></div><div className="card tile"><b>{up.p95Latency ?? '—'} ms</b><span className="muted">p95 latency</span></div><div className="card tile"><b>{incidents.length}</b><span className="muted">incidents</span></div></div>
    <h2>Live status history</h2>
    <StatusStrip label="status over the last 7 days" cells={hourly.slice(-168).map(h => ({ status: h.down ? (h.up ? 'slow' : 'down') : 'up', title: `${h.hour.slice(0, 13)}h — ${h.up} up, ${h.down} down, ${h.avgLatency} ms` }))} />
    <div className="cgrid"><LineChart title="Response time (hourly avg)" unit=" ms" data={hourly.map(h => ({ x: h.hour, y: h.avgLatency }))} /><BarChart title="Checks per hour" goodLabel="up" badLabel="down" goodColor="#16a34a" data={hourly.slice(-48).map(h => ({ label: h.hour.slice(0, 13), value: h.up, value2: h.down }))} /></div>
    <h2>Health check</h2>
    <p className="muted">{p.healthUrl ? 'Deep check: Helm calls this address, and the app reports whether its database and AI providers work.' : 'Basic check: Helm only confirms the address answers. Add the app\'s /api/health address for a deep check.'}{checks.at(-1)?.detail && <> Last result: <b>{checks.at(-1)!.detail}</b></>}</p>
    <HealthForm id={p.id} healthUrl={p.healthUrl} hasBypass={!!p.bypassEncrypted} />
    <h2>Recovery</h2><AutoRecoverToggle id={p.id} on={p.autorecover} canRedeploy={!!(host?.canWrite && getAdapter(host.provider).redeploy)} />
    <h2>Incidents</h2>{incidents.length ? <table><tbody>{incidents.map(i => <tr key={i.id}><td>{i.startedAt.slice(0, 16).replace('T', ' ')}</td><td>{i.resolvedAt ? `resolved ${i.resolvedAt.slice(0, 16).replace('T', ' ')}` : <span className="err">ongoing</span>}</td></tr>)}</tbody></table> : <p className="muted">None. 🎉</p>}
    <h2>API & LLM keys</h2>
    <table><thead><tr><th>Name</th><th>Service</th><th>Status</th><th>Value</th><th>Expires</th></tr></thead><tbody>{secrets.map(s => <tr key={s.id}><td>{s.name}</td><td>{s.service}</td><td><Dot status={statusOf(s.id)} />{statusOf(s.id)}</td><td><code>{s.mask}</code></td><td>{s.expiresAt?.slice(0, 10) ?? '—'}</td></tr>)}</tbody></table>
    <AddSecretForm projectId={p.id} />
    <h2>Errors & crashes (30d)</h2>
    <div className="cgrid"><BarChart title="Errors per day" goodLabel="" badLabel="errors" data={errDays.map(d => ({ label: d.day, value: 0, value2: d.bad }))} /><BarChart title="LLM / API calls per day" data={usage.map(d => ({ label: d.day, value: d.calls - d.errors, value2: d.errors }))} /></div>
    {errs.length > 0 && <table><thead><tr><th>Error</th><th>Count</th><th>Last seen</th></tr></thead><tbody>{errs.slice(0, 10).map(g => <tr key={g.fingerprint}><td>{g.message.slice(0, 120)}</td><td>{g.count}</td><td>{g.lastSeen.slice(0, 16).replace('T', ' ')}</td></tr>)}</tbody></table>}
    <h2>Send errors & usage from this app (optional)</h2>
    <p className="muted">Monitoring works without this. Add it only if you want crash reports, LLM usage and login stats from the app itself. Never send keys or request bodies; they are dropped server-side anyway.</p>
    <pre>{`await fetch("${hub_url}/api/ingest/${p.id}", {
  method: "POST",
  headers: { "content-type": "application/json", "x-ingest-token": "${ingestToken(p.id)}" },
  body: JSON.stringify({ kind: "error", message: err.message, stack: err.stack, route })
  // or { kind: "usage", service: "openai", model, keyName: "OPENAI_API_KEY", tokensIn, tokensOut, costUsd, ok, latencyMs }
  // or { kind: "login", ok: true, ip, user }
})`}</pre>
    <h2>Activity log</h2><table><tbody>{log.slice(0, 20).map(l => <tr key={l.id}><td>{l.at.slice(0, 16).replace('T', ' ')}</td><td>{l.kind}</td><td>{l.detail}</td></tr>)}</tbody></table>
  </>)
}
