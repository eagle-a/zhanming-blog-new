import type { Metadata } from 'next'

export const metadata: Metadata = { title: '留言板', alternates: { canonical: '/comments' } }

export default function CommentsLayout({ children }: { children: React.ReactNode }) {
	return children
}
