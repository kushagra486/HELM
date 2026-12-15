import { describe, it, expect } from 'vitest'
import { encrypt, decrypt, mask, masterKey, VaultError } from '@/lib/vault'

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
  it('masks completely: no character of the secret is ever shown (the dashboard has no login)', () => {
    expect(mask('abcd1234')).toBe('••••••••'); expect(mask('abc')).toBe('••••••••'); expect(mask('abcd1234')).not.toContain('1234')
  })
  it('accepts a long passphrase from a password manager as the master key', () => {
    const old = process.env.HUB_MASTER_KEY; process.env.HUB_MASTER_KEY = 'Xk9#mQ2vLp7$wZr4Tn8!bYc3Hd6@Jf5G-aB'
    expect(decrypt(encrypt('hello'))).toBe('hello'); expect(masterKey()).toHaveLength(32); process.env.HUB_MASTER_KEY = old
  })
  it('rejects a short or missing master key', () => {
    const old = process.env.HUB_MASTER_KEY
    process.env.HUB_MASTER_KEY = 'short-password'; expect(() => encrypt('x')).toThrow(VaultError)
    delete process.env.HUB_MASTER_KEY; expect(() => encrypt('x')).toThrow(VaultError); process.env.HUB_MASTER_KEY = old
  })
  it('a legacy base64 32-byte key still works', () => { expect(masterKey()).toHaveLength(32) })
})
