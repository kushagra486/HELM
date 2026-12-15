import './globals.css'
import Link from 'next/link'
export const metadata = { title: 'Helm', robots: { index: false, follow: false } }
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body><nav><b>⎈ Helm</b><Link href="/">Dashboard</Link><Link href="/apps">Apps</Link><Link href="/llms">LLMs</Link><Link href="/insights">Insights</Link><Link href="/accounts">Accounts</Link></nav><main>{children}</main></body></html>)
}
