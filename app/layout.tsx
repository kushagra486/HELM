import './globals.css'
import Link from 'next/link'
export const metadata = { title: 'Project Hub', robots: { index: false, follow: false } }
export default function Root({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body><nav><b>Project Hub</b><Link href="/">Dashboard</Link><Link href="/insights">Insights</Link><Link href="/accounts">Accounts</Link></nav><main>{children}</main></body></html>)
}
