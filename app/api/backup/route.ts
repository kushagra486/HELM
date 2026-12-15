import { NextResponse } from 'next/server'
import { requireOwner } from '@/lib/auth'
import { makeHub } from '@/lib/server'
export const maxDuration = 60
export async function POST() {
  if (!(await requireOwner())) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  return NextResponse.json(await makeHub().hub.runBackup())
}
