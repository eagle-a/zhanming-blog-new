import type { Metadata } from 'next'

export const metadata: Metadata = { title: '友链', alternates: { canonical: '/bloggers' } }

export default function BloggersLayout({ children }: { children: React.ReactNode }) {
	return children
}
