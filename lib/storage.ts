import { AwsClient } from 'aws4fetch'

export type StorageConfig = { endpoint: string; bucket: string; accessKeyId: string; secretAccessKey: string; region?: string }
export type StoredObject = { key: string; size: number; modified: string }
export interface ObjectStorage {
  put(key: string, body: Uint8Array, contentType: string): Promise<void>
  get(key: string): Promise<Uint8Array>
  list(prefix: string): Promise<StoredObject[]>
  delete(key: string): Promise<void>
}

/** Any S3-compatible bucket: Cloudflare R2, Backblaze B2, Supabase Storage (S3), Wasabi, MinIO... Path-style URLs. */
export const createStorage = (c: StorageConfig): ObjectStorage => {
  const aws = new AwsClient({ accessKeyId: c.accessKeyId, secretAccessKey: c.secretAccessKey, region: c.region ?? 'auto', service: 's3' })
  const base = `${c.endpoint.replace(/\/$/, '')}/${c.bucket}`
  const url = (k: string) => `${base}/${k.split('/').map(encodeURIComponent).join('/')}`
  // Errors carry only method + status: never credentials, never response bodies.
  const call = async (method: string, u: string, body?: Uint8Array, type?: string) => {
    const res = await aws.fetch(u, { method, body: body as unknown as BodyInit, headers: type ? { 'content-type': type } : undefined })
    if (!res.ok) throw new Error(`Storage ${method} failed: HTTP ${res.status}`)
    return res
  }
  return {
    put: async (k, b, t) => { await call('PUT', url(k), b, t) },
    get: async k => new Uint8Array(await (await call('GET', url(k))).arrayBuffer()),
    delete: async k => { await call('DELETE', url(k)) },
    list: async prefix => {
      const xml = await (await call('GET', `${base}?list-type=2&prefix=${encodeURIComponent(prefix)}`)).text()
      return [...xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g)].map(m => ({ key: /<Key>(.*?)<\/Key>/.exec(m[1])![1], size: Number(/<Size>(\d+)<\/Size>/.exec(m[1])?.[1] ?? 0), modified: /<LastModified>(.*?)<\/LastModified>/.exec(m[1])?.[1] ?? '' }))
    },
  }
}

export const createStorageFromEnv = (): ObjectStorage | undefined => {
  const { S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_REGION } = process.env
  return S3_ENDPOINT && S3_BUCKET && S3_ACCESS_KEY_ID && S3_SECRET_ACCESS_KEY ? createStorage({ endpoint: S3_ENDPOINT, bucket: S3_BUCKET, accessKeyId: S3_ACCESS_KEY_ID, secretAccessKey: S3_SECRET_ACCESS_KEY, region: S3_REGION }) : undefined
}
