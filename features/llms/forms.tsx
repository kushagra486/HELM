'use client'
import { post, useAction } from '@/lib/client'
import { KEY_SERVICES } from '@/lib/catalog'

export const AddKeyForm = ({ apps }: { apps: { id: string; name: string }[] }) => { const a = useAction(); return (
  <form className="card" style={{ display: 'grid', gap: 8 }} onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/secrets', { name: d.get('name'), service: d.get('service'), value: d.get('value'), expiresAt: d.get('expiresAt'), appIds: d.getAll('appIds') }); f.reset() }) }}>
    <div className="row"><input name="name" placeholder="Name, e.g. GROQ_API_KEY" required /><input name="service" list="llm-svc" placeholder="Provider" required /><datalist id="llm-svc">{KEY_SERVICES.map(s => <option key={s} value={s} />)}</datalist><input name="value" type="password" placeholder="Key value" required autoComplete="off" /><input name="expiresAt" type="date" title="Optional expiry" /></div>
    <div className="muted">Used by: {apps.length ? apps.map(x => <label key={x.id} style={{ marginRight: 10 }}><input type="checkbox" name="appIds" value={x.id} /> {x.name}</label>) : 'add apps first'}</div>
    <div><button disabled={a.busy}>Save key</button> <span className="muted">Stored encrypted. Helm never shows it again, not even the last characters.</span></div>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }
