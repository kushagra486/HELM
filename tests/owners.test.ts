import { describe, it, expect } from 'vitest'
import { ownerEmails, isOwnerEmail } from '@/lib/owners'

describe('owner emails', () => {
  it('collects OWNER_EMAIL and OWNER_EMAIL_1..3, trimmed, lowercased, deduplicated', () => {
    const env = { OWNER_EMAIL_1: ' A@x.com ', OWNER_EMAIL_2: 'b@x.com', OWNER_EMAIL_3: 'a@X.com', OWNER_EMAIL: 'c@x.com' }
    expect(ownerEmails(env).sort()).toEqual(['a@x.com', 'b@x.com', 'c@x.com'])
  })
  it('also accepts a comma-separated list in any of them', () => expect(ownerEmails({ OWNER_EMAIL: 'a@x.com, b@x.com' }).sort()).toEqual(['a@x.com', 'b@x.com']))
  it('matches case-insensitively and rejects strangers', () => {
    const env = { OWNER_EMAIL_1: 'Me@x.com' }; expect(isOwnerEmail('me@X.COM', env)).toBe(true); expect(isOwnerEmail('other@x.com', env)).toBe(false)
  })
  it('nobody is owner when none are configured, and missing emails never match', () => {
    expect(ownerEmails({})).toEqual([]); expect(isOwnerEmail('a@x.com', {})).toBe(false); expect(isOwnerEmail(undefined, {})).toBe(false); expect(isOwnerEmail(null, { OWNER_EMAIL: 'a@x.com' })).toBe(false); expect(isOwnerEmail('', { OWNER_EMAIL: '' })).toBe(false)
  })
})
