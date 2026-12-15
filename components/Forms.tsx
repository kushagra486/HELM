'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'

const post = async (url: string, body: unknown, method = 'POST') => {
  const r = await fetch(url, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
  const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? 'Request failed'); return j
}
const useAction = () => { const r = useRouter(); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false)
  return { err, busy, run: async (fn: () => Promise<unknown>) => { setErr(''); setBusy(true); try { await fn(); r.refresh() } catch (e) { setErr((e as Error).message) } finally { setBusy(false) } } } }

export const LoginForm = () => {
  const r = useRouter(); const [err, setErr] = useState('')
  return (<form className="card" style={{ maxWidth: 360, margin: '10vh auto', display: 'grid', gap: 10 }} onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget); try { await post('/api/login', { email: f.get('email'), password: f.get('password') }); r.push('/') } catch (x) { setErr((x as Error).message) } }}>
    <h1>📡 Keepwatch</h1><p className="muted">Sign in</p><input name="email" type="email" placeholder="Email" required autoComplete="username" /><input name="password" type="password" placeholder="Password" required autoComplete="current-password" /><button>Continue</button>{err && <p className="err" role="alert">{err}</p>}</form>)
}

export const MfaForm = () => {
  const r = useRouter(); const sb = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!)
  const [factor, setFactor] = useState<{ id: string; qr?: string } | null>(null); const [err, setErr] = useState('')
  const start = async () => {
    const { data: l } = await sb.auth.mfa.listFactors(); const existing = l?.totp?.find(f => f.status === 'verified')
    if (existing) return setFactor({ id: existing.id })
    for (const f of l?.all ?? []) if (f.status === 'unverified') await sb.auth.mfa.unenroll({ factorId: f.id })
    const { data, error } = await sb.auth.mfa.enroll({ factorType: 'totp' }); if (error) return setErr(error.message)
    setFactor({ id: data.id, qr: data.totp.qr_code })
  }
  return (<div className="card" style={{ maxWidth: 380, margin: '8vh auto', display: 'grid', gap: 10 }}><h1>Two-step verification</h1>
    {!factor ? <button onClick={start}>Continue</button> : <form style={{ display: 'grid', gap: 10 }} onSubmit={async e => { e.preventDefault(); const code = String(new FormData(e.currentTarget).get('code')); const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: factor.id, code }); error ? setErr(error.message) : r.push('/') }}>
      {factor.qr && <><p className="muted">Scan with an authenticator app, then enter the 6-digit code.</p><img src={factor.qr} alt="TOTP QR code" width={180} height={180} /></>}
      <input name="code" inputMode="numeric" pattern="[0-9]{6}" placeholder="123456" required autoComplete="one-time-code" /><button>Verify</button></form>}
    {err && <p className="err" role="alert">{err}</p>}</div>)
}

export const AddAccountForm = () => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/accounts', { provider: d.get('provider'), label: d.get('label'), token: d.get('token'), canWrite: d.get('canWrite') === 'on' }); f.reset() }) }}>
    <select name="provider">{['github', 'vercel', 'netlify', 'cloudflare', 'supabase'].map(p => <option key={p}>{p}</option>)}</select>
    <input name="label" placeholder="Label, e.g. Vercel – client A" required /><input name="token" type="password" placeholder="API token (read-only is best)" required autoComplete="off" />
    <label className="muted"><input type="checkbox" name="canWrite" /> token may redeploy</label><button disabled={a.busy}>Connect</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }

export const ImportButton = ({ id }: { id: string }) => { const a = useAction(); return <><button className="ghost" disabled={a.busy} onClick={() => a.run(() => post(`/api/accounts/${id}/import`, {}))}>{a.busy ? 'Importing…' : 'Import projects'}</button>{a.err && <span className="err"> {a.err}</span>}</> }

export const AddProjectForm = () => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/projects', { name: d.get('name'), url: d.get('url') }); f.reset() }) }}>
    <input name="name" placeholder="Project name" required /><input name="url" type="url" placeholder="https://myapp.com" required /><button disabled={a.busy}>Add project</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }

export const AutoRecoverToggle = ({ id, on, canRedeploy }: { id: string; on: boolean; canRedeploy: boolean }) => { const a = useAction(); return (
  <label><input type="checkbox" checked={on} disabled={a.busy || !canRedeploy} onChange={e => a.run(() => post(`/api/projects/${id}`, { autorecover: e.target.checked }, 'PATCH'))} /> Auto-redeploy when down {!canRedeploy && <span className="muted">(needs a Vercel/Netlify account with a redeploy-enabled token)</span>}{a.err && <span className="err"> {a.err}</span>}</label>) }

export const AddSecretForm = ({ projectId }: { projectId: string }) => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/secrets', { projectId, name: d.get('name'), service: d.get('service'), value: d.get('value'), expiresAt: d.get('expiresAt') }); f.reset() }) }}>
    <input name="name" placeholder="Name, e.g. OPENAI_API_KEY" required /><input name="service" list="svc" placeholder="Service (openai, anthropic…)" required /><datalist id="svc">{['openai', 'anthropic', 'gemini', 'openrouter', 'groq', 'stripe', 'other'].map(s => <option key={s} value={s} />)}</datalist>
    <input name="value" type="password" placeholder="Secret value" required autoComplete="off" /><input name="expiresAt" type="date" title="Optional expiry" /><button disabled={a.busy}>Save key</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }

export const RevealButton = ({ id }: { id: string }) => { const [v, setV] = useState(''); const [err, setErr] = useState(''); return v ? <><code>{v}</code> <button className="ghost" onClick={() => { navigator.clipboard.writeText(v); }}>Copy</button> <button className="ghost" onClick={() => setV('')}>Hide</button></> :
  <><button className="ghost" onClick={async () => { const pw = prompt('Re-enter your password to reveal this secret'); if (!pw) return; try { setV((await post(`/api/secrets/${id}/reveal`, { password: pw })).value); setTimeout(() => setV(''), 30_000) } catch (e) { setErr((e as Error).message) } }}>Reveal</button>{err && <span className="err"> {err}</span>}</> }
