import { useMemo } from 'react'
import { publicationDate } from '@/lib/publication-date'
import { parsePublicationDate } from '@/lib/publication-schedule'
import { useWriteStore } from '../stores/write-store'
import { rewriteLocalImages } from '../services/local-images'

export function useWriteData() {
	const { form, images } = useWriteStore()

	// Replace local-image placeholders with preview URLs
	const processedMarkdown = useMemo(() => {
		const previews = new Map<string, string>()
		for (const img of images) {
			if (img.type === 'file') {
				previews.set(img.id, img.previewUrl)
			}
		}
		return rewriteLocalImages(form.md, id => previews.get(id))
	}, [form.md, images])

	const title = form.title || 'Untitled'
	const instant = parsePublicationDate(form.date)
	const date = instant ? publicationDate(instant).format('YYYY年 M月 D日') : ''

	return {
		markdown: processedMarkdown,
		title,
		date
	}
}
