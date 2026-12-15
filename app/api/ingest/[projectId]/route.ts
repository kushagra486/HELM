import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
// Opt-in: an app POSTs usage / error / login events here with its project's ingest token.
export async function POST(req: Request, { params }: { params: Promise<{ projectId: string }> }) {
  if (Number(req.headers.get('content-length') ?? 0) > 16_384) return NextResponse.json({ error: 'Payload too large (max 16 KB)' }, { status: 413 })
  try { await makeHub().hub.ingest((await params).projectId, req.headers.get('x-ingest-token') ?? '', await req.json()); return NextResponse.json({ ok: true }, { status: 202 }) }
  catch (e) { const m = (e as Error).message; return NextResponse.json({ error: m }, { status: /token/i.test(m) ? 401 : 400 }) }
}
