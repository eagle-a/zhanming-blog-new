import type { Metadata } from 'next'

export const metadata: Metadata = { title: '项目', alternates: { canonical: '/projects' } }

export default function ProjectsLayout({ children }: { children: React.ReactNode }) {
	return children
}
