import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'

export class VaultError extends Error {}

const key = (): Buffer => {
  const raw = process.env.HUB_MASTER_KEY
  const k = raw ? Buffer.from(raw, 'base64') : Buffer.alloc(0)
  if (k.length !== 32) throw new VaultError('HUB_MASTER_KEY must be 32 bytes (base64)')
  return k
}

export const encrypt = (plain: string): string => {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', key(), iv)
  const ct = Buffer.concat([c.update(plain, 'utf8'), c.final()])
  return ['v1', iv.toString('base64'), c.getAuthTag().toString('base64'), ct.toString('base64')].join(':')
}

export const decrypt = (blob: string): string => {
  try {
    const [v, iv, tag, ct] = blob.split(':')
    if (v !== 'v1' || !iv || !tag || ct === undefined) throw new Error('format')
    const d = createDecipheriv('aes-256-gcm', key(), Buffer.from(iv, 'base64'))
    d.setAuthTag(Buffer.from(tag, 'base64'))
    return Buffer.concat([d.update(Buffer.from(ct, 'base64')), d.final()]).toString('utf8')
  } catch (e) {
    if (e instanceof VaultError) throw e
    throw new VaultError('Could not decrypt value (wrong key or corrupted data)')
  }
}

export const mask = (plain: string): string => (plain.length > 4 ? `••••${plain.slice(-4)}` : '••••')
