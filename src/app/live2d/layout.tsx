import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'Live2D 展示', alternates: { canonical: '/live2d' } }

export default function Live2DLayout({ children }: { children: React.ReactNode }) {
	return children
}
