import { NextResponse } from 'next/server'
import { makeHub } from '@/lib/server'
export const maxDuration = 60
export async function POST() {
  return NextResponse.json(await makeHub().hub.runBackup())
}
