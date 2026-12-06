'use client'

import { useParams } from 'next/navigation'
import { useWriteStore } from '../stores/write-store'
import { usePreviewStore } from '../stores/preview-store'
import { useLoadBlog } from '../hooks/use-load-blog'
import { WriteEditor } from '../components/editor'
import { WriteSidebar } from '../components/sidebar'
import { WriteActions } from '../components/actions'
import { WritePreview } from '../components/preview'

export default function WriteContent() {
	const params = useParams() as { slug?: string }
	const slug = params?.slug || ''

	const { form, cover, originalSlug, loadBlogForEdit } = useWriteStore()
	const { isPreview, closePreview } = usePreviewStore()
	const { loading } = useLoadBlog(slug)

	const coverPreviewUrl = cover ? (cover.type === 'url' ? cover.url : cover.previewUrl) : null

	if (!slug) {
		return <div className='flex h-screen items-center justify-center text-sm text-red-500'>无效的博客 ID</div>
	}

	if (originalSlug !== slug) {
		return (
			<div className='text-secondary flex h-screen items-center justify-center gap-3 text-sm'>
				<span>{loading ? '正在载入文章…' : '文章尚未载入'}</span>
				{!loading && (
					<button type='button' className='rounded-lg border px-3 py-2' onClick={() => void loadBlogForEdit(slug)}>
						重新载入
					</button>
				)}
			</div>
		)
	}

	return isPreview ? (
		<WritePreview form={form} coverPreviewUrl={coverPreviewUrl} onClose={closePreview} slug={slug} />
	) : (
		<>
			<h1 className='sr-only'>编辑文章</h1>
			<div className='flex h-full justify-center gap-6 px-6 pt-24 pb-12'>
				<WriteEditor />
				<WriteSidebar />
			</div>

			<WriteActions />
		</>
	)
}
