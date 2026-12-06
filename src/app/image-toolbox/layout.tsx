import type { Metadata } from 'next'

export const metadata: Metadata = { title: '图片工具箱', alternates: { canonical: '/image-toolbox' } }

export default function ImageToolboxLayout({ children }: { children: React.ReactNode }) {
	return children
}
