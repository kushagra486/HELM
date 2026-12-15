import { makeHub } from '@/lib/server'
import { groupErrors, usageByDay, usageBy, loginSummary, countByDay, type Ev } from '@/lib/analysis'
import { LineChart, BarChart, StatusStrip, Dot } from '@/components/charts'
const money = (n: number) => `$${n.toFixed(n < 1 ? 4 : 2)}`

export default async function Insights() {
  const { store } = makeHub(); const now = new Date(); const since = new Date(now.getTime() - 30 * 86_400_000).toISOString()
  const deployEvents = ([...(await store.listEvents({ kind: 'deploy', since })), ...(await store.listEvents({ kind: 'ci', since })), ...(await store.listEvents({ kind: 'status', since }))] as Ev[] & { id: string }[]).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25) as (Ev & { id: string })[]
  const [usage, errors, logins, keychecks, secrets, projects, snaps] = await Promise.all([
    store.listEvents({ kind: 'usage', since }), store.listEvents({ kind: 'error', since }), store.listEvents({ since }), store.listEvents({ kind: 'keycheck', since }),
    store.listSecrets(), store.listProjects(), store.listEvents({ kind: 'analysis', limit: 60 })])
  const U = usage as Ev[], E = errors as Ev[], L = (logins as Ev[]).filter(e => e.kind === 'hub_login' || e.kind === 'login'), pname = (id?: string) => projects.find(p => p.id === id)?.name ?? '—'
  const byDay = usageByDay(U), byModel = usageBy(U, 'model'), byKey = usageBy(U, 'secretId'), errGroups = groupErrors(E), ls = loginSummary(L, now)
  const tot = byDay.reduce((a, d) => ({ calls: a.calls + d.calls, tokens: a.tokens + d.tokensIn + d.tokensOut, cost: a.cost + d.costUsd, errors: a.errors + d.errors }), { calls: 0, tokens: 0, cost: 0, errors: 0 })
  return (<>
    <h1>Insights <span className="muted">last 30 days</span></h1>
    <nav style={{ position: 'static', padding: 0, border: 0 }}><a href="#deploys">Deploys</a><a href="#keys">Keys</a><a href="#llm">LLM usage</a><a href="#errors">Errors</a><a href="#logins">Logins</a><a href="#history">Analysis history</a></nav>

    <h2 id="deploys">Deploys, CI & project status</h2>
    {deployEvents.length > 0 ? <table><thead><tr><th>When (UTC)</th><th>Type</th><th>Project</th><th>Result</th><th>Detail</th></tr></thead><tbody>{deployEvents.map(e => <tr key={e.id}><td>{e.at.slice(5, 16).replace('T', ' ')}</td><td>{e.kind === 'ci' ? 'Workflow' : e.kind === 'status' ? 'Status' : 'Deploy'}</td><td>{e.data.project}</td><td>{e.data.ok ? <span>✓ {e.data.state}</span> : <span className="err">✗ {e.data.state}</span>}</td><td className="muted">{String(e.data.detail ?? '').slice(0, 90)}</td></tr>)}</tbody></table> : <p className="muted">Nothing yet. Helm checks Vercel, GitHub and Supabase every 15 minutes using the accounts you linked.</p>}

    <h2 id="keys">API & LLM keys — active status</h2>
    <table><thead><tr><th>Key</th><th>Project</th><th>Service</th><th>Status</th><th>Last 30 checks</th><th>Calls</th><th>Tokens</th><th>Cost</th><th>Err %</th></tr></thead><tbody>
      {secrets.map(s => { const hist = keychecks.filter(k => k.secretId === s.id), last = hist.at(-1)?.data.status ?? 'unchecked', u = byKey.find(x => x.key === s.id)
        return <tr key={s.id}><td>{s.name}</td><td>{pname(s.projectId)}</td><td>{s.service}</td><td><Dot status={last} />{last}</td><td style={{ minWidth: 120 }}><StatusStrip label={`${s.name} key status history`} cells={hist.slice(-30).map(h => ({ status: h.data.status === 'active' ? 'up' : h.data.status === 'invalid' ? 'down' : 'slow', title: `${h.at.slice(0, 16)} — ${h.data.status}` }))} /></td><td>{u?.calls ?? 0}</td><td>{(u ? u.tokensIn + u.tokensOut : 0).toLocaleString()}</td><td>{money(u?.costUsd ?? 0)}</td><td>{u?.calls ? Math.round((u.errors / u.calls) * 100) : 0}%</td></tr> })}
    </tbody></table>{!secrets.length && <p className="muted">No keys saved yet. Add them on a project page; supported services are checked hourly with a free read-only call.</p>}

    <h2 id="llm">LLM & API usage</h2>
    <div className="tiles"><div className="card tile"><b>{tot.calls.toLocaleString()}</b><span className="muted">calls</span></div><div className="card tile"><b>{tot.tokens.toLocaleString()}</b><span className="muted">tokens</span></div><div className="card tile"><b>{money(tot.cost)}</b><span className="muted">estimated cost</span></div><div className="card tile"><b>{tot.calls ? Math.round((tot.errors / tot.calls) * 100) : 0}%</b><span className="muted">failed calls</span></div></div>
    <div className="cgrid" style={{ marginTop: 12 }}>
      <BarChart title="Calls per day" data={byDay.map(d => ({ label: d.day, value: d.calls - d.errors, value2: d.errors }))} />
      <LineChart title="Tokens per day" data={byDay.map(d => ({ x: d.day, y: d.tokensIn + d.tokensOut }))} color="#7c3aed" />
      <LineChart title="Estimated cost per day" prefix="$" data={byDay.map(d => ({ x: d.day, y: d.costUsd }))} color="#d97706" />
      <BarChart title="Calls by model" goodLabel="ok" data={byModel.slice(0, 10).map(m => ({ label: `0-0${m.key}`.slice(-14), value: m.calls - m.errors, value2: m.errors }))} />
    </div>

    <h2 id="errors">Errors & crash reports</h2>
    <div className="cgrid"><BarChart title="Errors per day" goodLabel="" badLabel="errors" data={countByDay(E).map(d => ({ label: d.day, value: 0, value2: d.bad + d.ok }))} /></div>
    <table><thead><tr><th>Error</th><th>Project(s)</th><th>Count</th><th>First</th><th>Last</th></tr></thead><tbody>{errGroups.slice(0, 15).map(g => <tr key={g.fingerprint}><td>{g.message.slice(0, 110)}</td><td>{[...g.projectIds.map(pname), ...g.apps].filter((x, i, a) => x !== '—' && a.indexOf(x) === i).join(', ') || '—'}</td><td>{g.count}</td><td>{g.firstSeen.slice(5, 16).replace('T', ' ')}</td><td>{g.lastSeen.slice(5, 16).replace('T', ' ')}</td></tr>)}</tbody></table>
    {!errGroups.length && <p className="muted">No error reports received. Apps send these only if you add the snippet from their project page.</p>}

    <h2 id="logins">Login analysis</h2>
    <div className="tiles"><div className="card tile"><b>{ls.total}</b><span className="muted">sign-ins</span></div><div className="card tile"><b style={{ color: ls.failed ? '#dc2626' : undefined }}>{ls.failed}</b><span className="muted">failed</span></div><div className="card tile"><b>{ls.newIps.length}</b><span className="muted">new IPs (24h)</span></div></div>
    <div className="cgrid" style={{ marginTop: 12 }}><BarChart title="Sign-ins per day" goodLabel="successful" badLabel="failed" goodColor="#16a34a" data={countByDay(L, e => e.data.ok === false).map(d => ({ label: d.day, value: d.ok, value2: d.bad }))} /></div>
    {ls.failedByIp.length > 0 && <table><thead><tr><th>Failed attempts by IP</th><th>Count</th></tr></thead><tbody>{ls.failedByIp.slice(0, 10).map(r => <tr key={r.ip}><td>{r.ip}</td><td>{r.count}</td></tr>)}</tbody></table>}
    {ls.newIps.length > 0 && <p className="muted">New IPs in the last 24h: {ls.newIps.join(', ')}</p>}

    <h2 id="history">Analysis history</h2>
    <p className="muted">A snapshot is saved every day at 00:00 UTC.</p>
    <div className="cgrid"><LineChart title="Error groups per snapshot" data={snaps.map(s => ({ x: s.at, y: (s.data.errorGroups ?? []).length }))} /><LineChart title="Failed sign-ins (30d window)" data={snaps.map(s => ({ x: s.at, y: s.data.logins?.failed ?? 0 }))} color="#dc2626" /></div>
    <table><thead><tr><th>Snapshot</th><th>Projects down</th><th>Error groups</th><th>Calls (30d)</th><th>Failed logins</th></tr></thead><tbody>{[...snaps].reverse().slice(0, 14).map(s => <tr key={s.id}><td>{s.at.slice(0, 16).replace('T', ' ')}</td><td>{Object.values(s.data.projects ?? {}).filter((p: any) => p.openIncident).length}</td><td>{(s.data.errorGroups ?? []).length}</td><td>{(s.data.usageByDay ?? []).reduce((a: number, d: any) => a + d.calls, 0)}</td><td>{s.data.logins?.failed ?? 0}</td></tr>)}</tbody></table>
  </>)
}
