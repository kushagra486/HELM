import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
import { isSharedKeyValid } from '@/lib/cronauth'

// Apps report usage, errors and logins here with one shared key (HELM_INGEST_KEY) and their app name.
export async function POST(req: Request) {
  if (!isSharedKeyValid(req.headers.get('x-helm-key'), process.env.HELM_INGEST_KEY)) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  if (Number(req.headers.get('content-length') ?? 0) > 16_384) return NextResponse.json({ error: 'Payload too large (max 16 KB)' }, { status: 413 })
  try { const b = await req.json(); await makeHub().hub.ingestForApp(String(b.app ?? ''), b); return NextResponse.json({ ok: true }, { status: 202 }) }
  catch (e) { const m = (e as Error).message; return NextResponse.json({ error: m }, { status: /unknown app/i.test(m) ? 404 : 400 }) }
}
