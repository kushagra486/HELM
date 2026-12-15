import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto'

export class VaultError extends Error {}

/** HUB_MASTER_KEY: either a base64-encoded 32-byte key (legacy) or any random passphrase of 32+ characters (hashed to 32 bytes). */
export const masterKey = (): Buffer => {
  const raw = process.env.HUB_MASTER_KEY
  if (!raw) throw new VaultError('HUB_MASTER_KEY is not set')
  if (/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) { const b = Buffer.from(raw, 'base64'); if (b.length === 32) return b }
  if (raw.length < 32) throw new VaultError('HUB_MASTER_KEY must be at least 32 random characters')
  return createHash('sha256').update(`helm-vault-v1:${raw}`).digest()
}
const key = masterKey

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

/** Shows nothing of the secret. The dashboard has no login, so not even the last characters are displayed. */
export const mask = (_plain: string): string => '••••••••'
