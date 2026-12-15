import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
export async function POST(req: Request) {
  const b = await req.json(); const name = String(b.name ?? '').trim().slice(0, 80)
  if (!name) return NextResponse.json({ error: 'Give the app a name' }, { status: 400 })
  return NextResponse.json(await makeHub().hub.createApp(name, b.notes ? String(b.notes).slice(0, 500) : undefined))
}
