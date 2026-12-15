import { makeHub } from '@/lib/server'
import { Dot } from '@/components/charts'
import { AddAppForm, AddLinkForm, AssignProject } from '@/features/apps/forms'

const KIND_LABEL: Record<string, string> = { repo: 'Repos', deployment: 'Deployments', backend: 'Backends', llm: 'AI services', worker: 'Workers', other: 'Other' }
const RES: [string, string][] = [['deployment', 'Live'], ['backend', 'Databases'], ['repo', 'Repos']]
const n = (x: number) => x.toLocaleString()

export default async function Apps() {
  const { hub } = makeHub(); const o = await hub.overview()
  return (<>
    <h1>Apps</h1>
    <p className="muted">Each app groups its repo, live deployments, backend and AI services in one place, so nothing is listed twice. Token and cost totals are the last 30 days, from apps that report to Helm.</p>
    <div className="grid">{o.apps.map(a => (
      <section key={a.id} className="card">
        <div><Dot status={a.status} /><b>{a.name}</b> <span className="muted">{a.projects.filter(p => p.url).length} monitored</span></div>
        {a.notes && <div className="muted">{a.notes}</div>}
        {Object.entries(KIND_LABEL).map(([kind, title]) => { const ls = a.links.filter(l => l.kind === kind); return ls.length ? <div key={kind}><span className="muted">{title}: </span>{ls.map((l, i) => <span key={l.id}>{i > 0 && ', '}{l.url ? <a href={l.url}>{l.label}</a> : l.label}{l.provider && <span className="muted"> ({l.provider})</span>}</span>)}</div> : null })}
        {RES.map(([kind, title]) => { const ps = a.projects.filter(p => (kind === 'deployment' ? p.kind === 'deployment' || p.kind === 'manual' : p.kind === kind)); return ps.length ? <div key={kind}><span className="muted">{title}: </span>{ps.map((p, i) => <span key={p.id}>{i > 0 && ', '}{p.url && <Dot status={p.status} />}<a href={`/projects/${p.id}`}>{p.name}</a>{p.provider && <span className="muted"> ({p.provider})</span>}</span>)}</div> : null })}
        {a.keys.length > 0 && <div><span className="muted">Keys: </span>{a.keys.map((k, i) => <span key={k.id}>{i > 0 && ', '}<Dot status={k.status} />{k.service}{k.models.length > 0 && <span className="muted"> ({k.models.length} models)</span>}</span>)}</div>}
        <div className="muted">{a.usage.calls ? `${n(a.usage.calls)} calls · ${n(a.usage.tokens)} tokens · $${a.usage.costUsd.toFixed(4)}${a.usage.errors ? ` · ${a.usage.errors} failed` : ''}` : 'No usage reported yet'}</div>
        <details><summary className="muted">Add a link</summary><AddLinkForm appId={a.id} /></details>
      </section>))}</div>
    {!o.apps.length && <p className="muted">No apps yet. Add one below, then assign projects to it.</p>}
    <h2>Add an app</h2><AddAppForm />
    {o.unassigned.length > 0 && <><h2>Not in an app yet <span className="muted">({o.unassigned.length})</span></h2>
      <table><thead><tr><th>Project</th><th>Address</th><th>Assign</th></tr></thead><tbody>{o.unassigned.map(p => <tr key={p.id}><td><Dot status={p.status} /><a href={`/projects/${p.id}`}>{p.name}</a></td><td className="muted">{p.url || '—'}</td><td>{o.apps.length ? <AssignProject projectId={p.id} apps={o.apps.map(a => ({ id: a.id, name: a.name }))} /> : <span className="muted">Add an app first</span>}</td></tr>)}</tbody></table></>}
  </>)
}
