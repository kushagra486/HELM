'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@supabase/ssr'
import { post } from '@/lib/client'
import { PasswordField } from '@/components/PasswordField'

export const LoginForm = () => {
  const r = useRouter(); const [err, setErr] = useState('')
  return (<form className="card" style={{ maxWidth: 360, margin: '10vh auto', display: 'grid', gap: 10 }} onSubmit={async e => { e.preventDefault(); const f = new FormData(e.currentTarget); try { await post('/api/login', { email: String(f.get('email') ?? '').trim(), password: f.get('password') }); r.push('/') } catch (x) { setErr((x as Error).message) } }}>
    <h1>⎈ Helm</h1><p className="muted">Sign in</p><input name="email" type="email" inputMode="email" placeholder="Email" required autoComplete="username" autoCapitalize="off" autoCorrect="off" spellCheck={false} /><PasswordField /><button>Continue</button>{err && <p className="err" role="alert">{err}</p>}</form>)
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
