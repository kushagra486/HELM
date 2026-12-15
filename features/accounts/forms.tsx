'use client'
import { post, useAction } from '@/lib/client'

export const AddAccountForm = () => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/accounts', { provider: d.get('provider'), label: d.get('label'), token: d.get('token'), canWrite: d.get('canWrite') === 'on' }); f.reset() }) }}>
    <select name="provider">{['github', 'vercel', 'netlify', 'cloudflare', 'supabase'].map(p => <option key={p}>{p}</option>)}</select>
    <input name="label" placeholder="Label, e.g. Vercel – client A" required /><input name="token" type="password" placeholder="API token (read-only is best)" required autoComplete="off" />
    <label className="muted"><input type="checkbox" name="canWrite" /> token may redeploy</label><button disabled={a.busy}>Connect</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }

export const ImportButton = ({ id }: { id: string }) => { const a = useAction(); return <><button className="ghost" disabled={a.busy} onClick={() => a.run(() => post(`/api/accounts/${id}/import`, {}))}>{a.busy ? 'Importing…' : 'Import projects'}</button>{a.err && <span className="err"> {a.err}</span>}</> }
