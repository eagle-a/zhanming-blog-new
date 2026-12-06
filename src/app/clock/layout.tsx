import type { Metadata } from 'next'

export const metadata: Metadata = { title: '时钟与计时器', alternates: { canonical: '/clock' } }

export default function ClockLayout({ children }: { children: React.ReactNode }) {
	return children
}
