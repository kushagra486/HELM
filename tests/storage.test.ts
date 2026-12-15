import { describe, it, expect, vi, afterEach } from 'vitest'
import { createStorage } from '@/lib/storage'

afterEach(() => vi.unstubAllGlobals())
const cfg = { endpoint: 'https://acct.r2.cloudflarestorage.com', bucket: 'helm-bucket', accessKeyId: 'AKIAEXAMPLE', secretAccessKey: 'secret', region: 'auto' }

describe('S3-compatible storage', () => {
  it('PUTs a signed request to a path-style URL', async () => {
    const f = vi.fn(async (_r: Request) => new Response('', { status: 200 })); vi.stubGlobal('fetch', f)
    await createStorage(cfg).put('backups/a.json.gz', new Uint8Array([1, 2]), 'application/gzip')
    const req = f.mock.calls[0][0] as Request
    expect(req.url).toBe('https://acct.r2.cloudflarestorage.com/helm-bucket/backups/a.json.gz'); expect(req.method).toBe('PUT'); expect(req.headers.get('authorization')).toMatch(/^AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE\//)
  })
  it('lists keys with size and date from the XML', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<ListBucketResult><Contents><Key>backups/a.json.gz</Key><LastModified>2026-12-15T00:00:00.000Z</LastModified><Size>42</Size></Contents><Contents><Key>backups/b.json.gz</Key><LastModified>2026-12-14T00:00:00.000Z</LastModified><Size>7</Size></Contents></ListBucketResult>', { status: 200 })))
    expect(await createStorage(cfg).list('backups/')).toEqual([{ key: 'backups/a.json.gz', size: 42, modified: '2026-12-15T00:00:00.000Z' }, { key: 'backups/b.json.gz', size: 7, modified: '2026-12-14T00:00:00.000Z' }])
  })
  it('throws with the status on a failed request (never leaks the secret key)', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('denied', { status: 403 })))
    const e = (await createStorage(cfg).put('k', new Uint8Array([1]), 'x').catch(x => x)) as Error; expect(e.message).toContain('403'); expect(e.message).not.toContain('secret')
  })
})
