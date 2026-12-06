import type { Metadata } from 'next'

export const metadata: Metadata = { title: '句子', alternates: { canonical: '/snippets' } }

export default function SnippetsLayout({ children }: { children: React.ReactNode }) {
	return children
}
