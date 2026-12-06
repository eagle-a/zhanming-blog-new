import { useCallback } from 'react'
import { toast } from 'sonner'
import { pushBlog } from '../services/push-blog'
import { deleteBlog } from '../services/delete-blog'
import { rewriteLocalImages } from '../services/local-images'
import { useWriteStore } from '../stores/write-store'
import { useAdminSession } from '@/hooks/use-admin-session'
import { formatLocalDateTime, parsePublicationDate, publicationSchedule } from '@/lib/publication-schedule'
import type { ImageItem } from '../types'

export function usePublish() {
	const loading = useWriteStore(state => state.loading)
	const { isAuth, login, logout } = useAdminSession()

	const onPublish = useCallback(async () => {
		const state = useWriteStore.getState()
		if (state.loading) return
		const { form, cover, images, mode, originalSlug, setLoading } = state
		const scheduledTime = parsePublicationDate(form.date)
		if (!form.hidden && scheduledTime && publicationSchedule(scheduledTime).scheduled) {
			if (!window.confirm(`文章将在本地时间 ${formatLocalDateTime(scheduledTime)} 之后公开。确认定时发布？`)) return
		}

		const stillEditingSameArticle = () => {
			const current = useWriteStore.getState()
			return current.session === state.session && current.form.slug === form.slug
		}
		try {
			setLoading(true)
			const saved = await pushBlog({
				form,
				cover,
				images,
				mode,
				originalSlug,
				onUploaded: urls => {
					if (!stillEditingSameArticle()) return
					const current = useWriteStore.getState()
					const updateImage = (item: ImageItem): ImageItem => {
						const url = urls.get(item.id)
						return url && item.type === 'file' ? { id: item.id, type: 'url', url } : item
					}
					const previews = new Set(
						[...current.images, ...(current.cover ? [current.cover] : [])].flatMap(item => (item.type === 'file' && urls.has(item.id) ? [item.previewUrl] : []))
					)
					useWriteStore.setState({
						form: { ...current.form, md: rewriteLocalImages(current.form.md, id => urls.get(id)) },
						images: current.images.map(updateImage),
						cover: current.cover ? updateImage(current.cover) : null
					})
					for (const preview of previews) URL.revokeObjectURL(preview)
				}
			})
			if (stillEditingSameArticle()) {
				useWriteStore.setState(current => ({
					mode: 'edit',
					originalSlug: saved.slug,
					form: { ...current.form, slug: saved.slug, version: saved.version, date: current.form.date === form.date ? saved.date : current.form.date }
				}))
			}
			if (saved.status === 'draft') toast.success('草稿已保存')
			else if (publicationSchedule(saved.date).scheduled) toast.success(`已定时，将于本地时间 ${formatLocalDateTime(saved.date)} 后公开`)
			else toast.success(mode === 'edit' ? '文章已更新' : '文章已保存，正在更新公开页面')
		} catch (error) {
			toast.error(error instanceof Error ? error.message : '保存失败')
		} finally {
			if (useWriteStore.getState().session === state.session) setLoading(false)
		}
	}, [])

	const onDelete = useCallback(async () => {
		const { originalSlug, form, setLoading, loading, session } = useWriteStore.getState()
		if (loading) return
		const targetSlug = originalSlug || form.slug
		if (!targetSlug) {
			toast.error('缺少 slug，无法删除')
			return
		}
		try {
			setLoading(true)
			await deleteBlog(targetSlug)
			toast.success('文章已删除')
			return useWriteStore.getState().session === session
		} catch (error) {
			console.error(error)
			toast.error(error instanceof Error ? error.message : '删除失败')
		} finally {
			if (useWriteStore.getState().session === session) setLoading(false)
		}
	}, [])

	return { isAuth, loading, login, logout, onPublish, onDelete }
}
