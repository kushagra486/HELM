'use client'
import { useState } from 'react'
import { post, useAction } from '@/lib/client'

export const AutoRecoverToggle = ({ id, on, canRedeploy }: { id: string; on: boolean; canRedeploy: boolean }) => { const a = useAction(); return (
  <label><input type="checkbox" checked={on} disabled={a.busy || !canRedeploy} onChange={e => a.run(() => post(`/api/projects/${id}`, { autorecover: e.target.checked }, 'PATCH'))} /> Auto-redeploy when down {!canRedeploy && <span className="muted">(needs a Vercel/Netlify account with a redeploy-enabled token)</span>}{a.err && <span className="err"> {a.err}</span>}</label>) }

export const AddSecretForm = ({ projectId }: { projectId: string }) => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/secrets', { projectId, name: d.get('name'), service: d.get('service'), value: d.get('value'), expiresAt: d.get('expiresAt') }); f.reset() }) }}>
    <input name="name" placeholder="Name, e.g. OPENAI_API_KEY" required /><input name="service" list="svc" placeholder="Service (openai, anthropic…)" required /><datalist id="svc">{['openai', 'anthropic', 'gemini', 'openrouter', 'groq', 'stripe', 'other'].map(s => <option key={s} value={s} />)}</datalist>
    <input name="value" type="password" placeholder="Secret value" required autoComplete="off" /><input name="expiresAt" type="date" title="Optional expiry" /><button disabled={a.busy}>Save key</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }

export const RevealButton = ({ id }: { id: string }) => { const [v, setV] = useState(''); const [err, setErr] = useState(''); return v ? <><code>{v}</code> <button className="ghost" onClick={() => { navigator.clipboard.writeText(v); }}>Copy</button> <button className="ghost" onClick={() => setV('')}>Hide</button></> :
  <><button className="ghost" onClick={async () => { const pw = prompt('Re-enter your password to reveal this secret'); if (!pw) return; try { setV((await post(`/api/secrets/${id}/reveal`, { password: pw })).value); setTimeout(() => setV(''), 30_000) } catch (e) { setErr((e as Error).message) } }}>Reveal</button>{err && <span className="err"> {err}</span>}</> }
