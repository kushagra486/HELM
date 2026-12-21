import { makeHub } from '@/lib/server'
import { Dot, BarChart } from '@/components/charts'
import { AddKeyForm } from '@/features/llms/forms'

const n = (x: number) => x.toLocaleString()

export default async function Llms() {
  const { hub } = makeHub(); const o = await hub.overview()
  const tokensByProvider = o.llm.filter(p => p.usage.calls).map(p => ({ label: p.service.slice(0, 12), value: p.usage.tokens - 0, value2: 0 }))
  return (<>
    <h1>AI services & keys</h1>
    <p className="muted">Every key grouped by provider: which apps use it, whether it is still accepted, which models it can reach, and token use over the last 30 days. Keys are checked every hour with a free, read-only call.</p>
    {tokensByProvider.length > 0 && <div className="cgrid" style={{ maxWidth: 640 }}><BarChart title="Tokens by provider (30 days)" goodLabel="tokens" badLabel="" data={tokensByProvider} /></div>}
    {o.llm.map(p => (
      <section key={p.service} className="card" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>{p.service}</h2>
        <div className="muted">{p.usage.calls ? `${n(p.usage.calls)} calls · ${n(p.usage.tokens)} tokens (${n(p.usage.tokensIn)} in / ${n(p.usage.tokensOut)} out) · $${p.usage.costUsd.toFixed(4)}${p.usage.errors ? ` · ${p.usage.errors} failed` : ''}` : 'No usage reported yet'}</div>
        {p.keys.length > 0 && <table><thead><tr><th>Key</th><th>Status</th><th>Used by</th><th>Models</th><th>Expires</th></tr></thead><tbody>{p.keys.map(k => <tr key={k.id}><td>{k.name} <code>{k.mask}</code></td><td><Dot status={k.status} />{k.status}</td><td>{k.appNames.join(', ') || <span className="muted">not linked</span>}</td><td>{k.models.length || '—'}</td><td>{k.expiresAt?.slice(0, 10) ?? '—'}</td></tr>)}</tbody></table>}
        {p.models.length > 0 && <details><summary className="muted">{p.models.length} available models</summary><p style={{ fontSize: 13 }}>{p.models.join(' · ')}</p></details>}
        {p.byModel.length > 0 && <table><thead><tr><th>Model used</th><th>Calls</th><th>Tokens</th></tr></thead><tbody>{p.byModel.map(m => <tr key={m.key}><td>{m.key}</td><td>{n(m.calls)}</td><td>{n(m.tokensIn + m.tokensOut)}</td></tr>)}</tbody></table>}
      </section>))}
    {!o.llm.length && <p className="muted">No keys yet. Add each provider key once below, and tick the apps that use it.</p>}
    <h2>Add a key</h2><AddKeyForm apps={o.apps.map(a => ({ id: a.id, name: a.name }))} />
  </>)
}
