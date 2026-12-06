import type { Metadata } from 'next'

export const metadata: Metadata = { title: '图片墙', alternates: { canonical: '/pictures' } }

export default function PicturesLayout({ children }: { children: React.ReactNode }) {
	return children
}
