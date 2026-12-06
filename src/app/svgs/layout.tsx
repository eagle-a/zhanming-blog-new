import type { Metadata } from 'next'

export const metadata: Metadata = { title: 'SVG 图标', alternates: { canonical: '/svgs' } }

export default function SvgsLayout({ children }: { children: React.ReactNode }) {
	return children
}
