import { useEffect } from 'react'
import { useWriteStore } from '../stores/write-store'

export function useLoadBlog(slug?: string) {
	const { loadBlogForEdit, loading } = useWriteStore()

	useEffect(() => {
		if (slug) {
			void loadBlogForEdit(slug)
		}
	}, [slug, loadBlogForEdit])

	return { loading }
}
