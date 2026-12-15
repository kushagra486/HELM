import { describe, it, expect, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: () => {}, refresh: () => {} }) }))
import { PasswordField } from '@/components/PasswordField'
import { LoginForm } from '@/features/auth/forms'

describe('sign-in form', () => {
  it('the password field starts hidden, with a Show button and no autocorrect/autocapitalise', () => {
    const html = renderToStaticMarkup(<PasswordField />)
    expect(html).toMatch(/type="password"/); expect(html).toContain('aria-label="Show password"'); expect(html).toContain('aria-pressed="false"')
    expect(html).toContain('autoCapitalize="off"'); expect(html).toContain('autoCorrect="off"'); expect(html).toContain('spellCheck="false"')
  })
  it('the login form uses it, and the email field is not auto-capitalised or auto-corrected', () => {
    const html = renderToStaticMarkup(<LoginForm />)
    expect(html).toContain('aria-label="Show password"'); expect(html).toMatch(/name="email"[^>]*autoCapitalize="off"|autoCapitalize="off"[^>]*name="email"/)
  })
})
