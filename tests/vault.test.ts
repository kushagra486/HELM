import { describe, it, expect } from 'vitest'
import { encrypt, decrypt, mask, VaultError } from '@/lib/vault'

describe('vault', () => {
  it('round-trips', () => expect(decrypt(encrypt('sk-secret-1234'))).toBe('sk-secret-1234'))
  it('differs per encryption', () => expect(encrypt('a')).not.toBe(encrypt('a')))
  it('throws VaultError on tamper', () => {
    const b = encrypt('hello'); const parts = b.split(':'); parts[3] = Buffer.from('xxxxx').toString('base64')
    expect(() => decrypt(parts.join(':'))).toThrow(VaultError)
  })
  it('throws VaultError on wrong key', () => {
    const b = encrypt('hello'); const old = process.env.HUB_MASTER_KEY
    process.env.HUB_MASTER_KEY = Buffer.alloc(32, 9).toString('base64')
    expect(() => decrypt(b)).toThrow(VaultError); process.env.HUB_MASTER_KEY = old
  })
  it('masks', () => {
    expect(mask('abcd1234')).toBe('••••1234')
    expect(mask('abc')).toBe('••••')
  })
})
