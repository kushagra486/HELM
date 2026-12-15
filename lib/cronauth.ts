import { timingSafeEqual } from 'node:crypto'

/** Bearer-secret check for the scheduler. A missing or short secret authorizes nobody (never "Bearer undefined"). */
export const isCronAuthorized = (header: string | null, secret: string | undefined): boolean => {
  if (!secret || secret.length < 16 || secret === 'undefined') return false
  const a = Buffer.from(header ?? ''), b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

/** The one key every app uses to report to Helm. Unset, short or wrong means nothing is accepted. */
export const isSharedKeyValid = (provided: string | null, secret: string | undefined): boolean => {
  if (!secret || secret.length < 16 || secret === 'undefined') return false
  const a = Buffer.from(provided ?? ''), b = Buffer.from(secret)
  return a.length === b.length && timingSafeEqual(a, b)
}
