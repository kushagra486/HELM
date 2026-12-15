type Env = Record<string, string | undefined>
const KEYS = ['OWNER_EMAIL', 'OWNER_EMAIL_1', 'OWNER_EMAIL_2', 'OWNER_EMAIL_3']

/** Everyone allowed to sign in. Each variable may hold one email or a comma-separated list. */
export const ownerEmails = (env: Env = process.env): string[] =>
  [...new Set(KEYS.flatMap(k => (env[k] ?? '').split(',')).map(s => s.trim().toLowerCase()).filter(Boolean))]

export const isOwnerEmail = (email: string | null | undefined, env: Env = process.env): boolean =>
  !!email && ownerEmails(env).includes(email.trim().toLowerCase())
