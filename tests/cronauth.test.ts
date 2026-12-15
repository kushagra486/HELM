import { describe, it, expect } from 'vitest'
import { isCronAuthorized } from '@/lib/cronauth'

const secret = 'a-long-random-cron-secret-0123456789'
describe('cron authorization', () => {
  it('accepts the exact bearer secret', () => expect(isCronAuthorized(`Bearer ${secret}`, secret)).toBe(true))
  it('rejects a wrong or missing header', () => { expect(isCronAuthorized('Bearer nope', secret)).toBe(false); expect(isCronAuthorized(null, secret)).toBe(false); expect(isCronAuthorized(secret, secret)).toBe(false) })
  it('rejects everything when the secret is not configured (no "Bearer undefined" bypass)', () => {
    expect(isCronAuthorized('Bearer undefined', undefined)).toBe(false); expect(isCronAuthorized('Bearer ', '')).toBe(false); expect(isCronAuthorized('Bearer undefined', 'undefined')).toBe(false)
  })
  it('rejects a short, guessable secret even if it matches', () => expect(isCronAuthorized('Bearer abc', 'abc')).toBe(false))
})

import { isSharedKeyValid } from '@/lib/cronauth'
describe('shared reporting key', () => {
  const key = 'a-long-shared-reporting-key-0123456789'
  it('accepts only the exact key', () => { expect(isSharedKeyValid(key, key)).toBe(true); expect(isSharedKeyValid('nope', key)).toBe(false); expect(isSharedKeyValid(null, key)).toBe(false) })
  it('nothing is accepted when the key is unset or weak', () => { expect(isSharedKeyValid('undefined', undefined)).toBe(false); expect(isSharedKeyValid('', '')).toBe(false); expect(isSharedKeyValid('short', 'short')).toBe(false) })
})
