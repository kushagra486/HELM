'use client'
import { useState } from 'react'
import { post, useAction } from '@/lib/client'

export const AutoRecoverToggle = ({ id, on, canRedeploy }: { id: string; on: boolean; canRedeploy: boolean }) => { const a = useAction(); return (
  <label><input type="checkbox" checked={on} disabled={a.busy || !canRedeploy} onChange={e => a.run(() => post(`/api/projects/${id}`, { autorecover: e.target.checked }, 'PATCH'))} /> Auto-redeploy when down {!canRedeploy && <span className="muted">(needs a Vercel/Netlify account with a redeploy-enabled token)</span>}{a.err && <span className="err"> {a.err}</span>}</label>) }

export const AddSecretForm = ({ projectId }: { projectId: string }) => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const f = e.currentTarget; const d = new FormData(f); a.run(async () => { await post('/api/secrets', { projectId, name: d.get('name'), service: d.get('service'), value: d.get('value'), expiresAt: d.get('expiresAt') }); f.reset() }) }}>
    <input name="name" placeholder="Name, e.g. OPENAI_API_KEY" required /><input name="service" list="svc" placeholder="Service (openai, anthropic…)" required /><datalist id="svc">{['openai', 'anthropic', 'gemini', 'openrouter', 'groq', 'stripe', 'other'].map(s => <option key={s} value={s} />)}</datalist>
    <input name="value" type="password" placeholder="Secret value" required autoComplete="off" /><input name="expiresAt" type="date" title="Optional expiry" /><button disabled={a.busy}>Save key</button>{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }


export const HealthForm = ({ id, healthUrl, hasBypass }: { id: string; healthUrl?: string; hasBypass: boolean }) => { const a = useAction(); return (
  <form className="row" onSubmit={e => { e.preventDefault(); const d = new FormData(e.currentTarget); const secret = String(d.get('bypassSecret') ?? ''); a.run(() => post(`/api/projects/${id}`, { healthUrl: d.get('healthUrl'), ...(secret ? { bypassSecret: secret } : {}) }, 'PATCH')) }}>
    <input name="healthUrl" type="url" defaultValue={healthUrl ?? ''} placeholder="https://your-app.vercel.app/api/health" />
    <input name="bypassSecret" type="password" placeholder={hasBypass ? 'Bypass secret saved (type to replace)' : 'Vercel bypass secret (optional)'} autoComplete="off" />
    <button disabled={a.busy}>Save</button>{healthUrl && <button type="button" className="ghost" disabled={a.busy} onClick={() => a.run(() => post(`/api/projects/${id}`, { healthUrl: '', bypassSecret: '' }, 'PATCH'))}>Clear</button>}{a.err && <p className="err" role="alert">{a.err}</p>}</form>) }
