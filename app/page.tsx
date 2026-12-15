import Link from 'next/link'
import { makeHub } from '@/lib/server'
import { uptimeStats } from '@/lib/analysis'
import { StatusStrip, Dot } from '@/components/charts'
import { AddProjectForm } from '@/components/Forms'
export const dynamic = 'force-dynamic'

export default async function Dashboard() {
  const { store } = makeHub()
  const [projects, accounts] = await Promise.all([store.listProjects(), store.listAccounts()])
  const rows = await Promise.all(projects.map(async p => {
    const checks = await store.recentChecks(p.id, 288); const inc = await store.openIncidentFor(p.id)
    const last = checks.at(-1)
    return { p, checks, inc, status: inc ? 'down' : last?.status ?? 'none', up: uptimeStats(checks) }
  }))
  const down = rows.filter(r => r.status === 'down').length, needs = accounts.filter(a => a.status !== 'ok').length
  const label = (id?: string) => accounts.find(a => a.id === id)?.label
  return (<>
    <h1>Dashboard</h1>
    <div className="tiles">
      <div className="card tile"><b>{rows.length}</b><span className="muted">projects</span></div>
      <div className="card tile"><b style={{ color: down ? '#dc2626' : '#16a34a' }}>{down}</b><span className="muted">down now</span></div>
      <div className="card tile"><b>{accounts.length}</b><span className="muted">connected accounts</span></div>
      <div className="card tile"><b style={{ color: needs ? '#d97706' : undefined }}>{needs}</b><span className="muted">accounts need attention</span></div>
    </div>
    <h2>Projects</h2>
    <div className="grid">{rows.map(({ p, checks, status, up }) => (
      <Link key={p.id} href={`/projects/${p.id}`} className="card" style={{ color: 'inherit' }}>
        <div><Dot status={status} /><b>{p.name}</b> <span className="muted">{status === 'none' ? 'not checked yet' : status}</span></div>
        <div className="muted">{p.url || 'no URL'}</div>
        <StatusStrip label={`${p.name} last 24h`} cells={checks.slice(-72).map(c => ({ status: c.status, title: `${c.at.slice(0, 16).replace('T', ' ')} — ${c.status} (${c.latencyMs} ms)` }))} />
        <div className="muted">{up.pct == null ? '—' : `${up.pct}% up · avg ${up.avgLatency} ms`} · {label(p.hostAccountId) ?? label(p.repoAccountId) ?? 'manual'}</div>
      </Link>))}</div>
    {!rows.length && <p className="muted">No projects yet. Connect an account under Accounts and import, or add one below.</p>}
    <h2>Add a project manually</h2><AddProjectForm />
  </>)
}
