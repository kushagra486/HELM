import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
export async function GET(req: Request) {
  return NextResponse.json(await makeHub().hub.listSecrets(new URL(req.url).searchParams.get('projectId') ?? undefined))
}
export async function POST(req: Request) {
  const b = await req.json()
  const { hub } = makeHub()
  const created = await hub.addSecret({ projectId: b.projectId || undefined, name: String(b.name).slice(0, 80), service: String(b.service).toLowerCase().slice(0, 40), value: String(b.value), expiresAt: b.expiresAt || undefined })
  for (const appId of Array.isArray(b.appIds) ? b.appIds : []) await hub.linkKey(created.id, String(appId))
  return NextResponse.json(created)
}
