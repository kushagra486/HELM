'use client'
import { useState } from 'react'

/** Password input with a Show/Hide button. Autocorrect and auto-capitalisation are off so phone keyboards cannot change what is typed. */
export const PasswordField = ({ name = 'password', placeholder = 'Password', autoComplete = 'current-password' }: { name?: string; placeholder?: string; autoComplete?: string }) => {
  const [show, setShow] = useState(false)
  return (
    <div style={{ display: 'flex', gap: 6 }}>
      <input name={name} type={show ? 'text' : 'password'} placeholder={placeholder} required autoComplete={autoComplete} autoCapitalize="off" autoCorrect="off" spellCheck={false} style={{ flex: 1, minWidth: 0 }} />
      <button type="button" className="ghost" onClick={() => setShow(s => !s)} aria-pressed={show} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
    </div>
  )
}
