import type { Metadata } from 'next'

export const metadata: Metadata = { title: '分享', alternates: { canonical: '/share' } }

export default function ShareLayout({ children }: { children: React.ReactNode }) {
	return children
}
