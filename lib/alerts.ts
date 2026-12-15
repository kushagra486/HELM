import type { AlertKind, AlertTarget } from './hub'

const subject = (k: AlertKind, p: AlertTarget) => ({ down: `🔴 ${p.name} is DOWN`, recovered: `🟢 ${p.name} recovered`, expiring: `🟡 Expiry warning: ${p.name}`, key: `🔑 API key rejected: ${p.name}`, storage: `📦 Storage warning: ${p.name}`, deploy: `🚧 Deploy / CI problem: ${p.name}` })[k]

export const sendAlert = async (kind: AlertKind, project: AlertTarget, detail: string): Promise<void> => {
  const text = `${subject(kind, project)}\n${detail}${project.url ? `\n${project.url}` : ''}`
  const jobs: Promise<unknown>[] = []
  if (process.env.RESEND_API_KEY && process.env.ALERT_EMAIL_TO)
    jobs.push(fetch('https://api.resend.com/emails', { method: 'POST', headers: { authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: process.env.ALERT_EMAIL_FROM ?? 'Helm <onboarding@resend.dev>', to: process.env.ALERT_EMAIL_TO, subject: subject(kind, project), text }) }))
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
    jobs.push(fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text }) }))
  await Promise.allSettled(jobs) // an alert channel failing must never break the check run
}
