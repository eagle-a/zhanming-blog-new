import { mutate } from 'swr'
import { uploadAdminMedia } from '@/lib/admin-media-client'
import { assertValidSlug } from '@/lib/config-validation'
import { parsePublicationDate } from '@/lib/publication-schedule'
import type { PostRecord } from '@/lib/posts-repository'
import type { ImageItem, PublishForm } from '../types'
import { rewriteLocalImages } from './local-images'

export type PushBlogParams = {
	form: PublishForm
	cover: ImageItem | null
	images: ImageItem[]
	mode: 'create' | 'edit'
	originalSlug: string | null
	onUploaded: (urls: ReadonlyMap<string, string>) => void
}

async function responseError(response: Response): Promise<string> {
	try {
		const body = (await response.json()) as { error?: string }
		return body.error || `保存失败（HTTP ${response.status}）`
	} catch {
		return `保存失败（HTTP ${response.status}）`
	}
}

export async function pushBlog({ form, cover, images, mode, originalSlug, onUploaded }: PushBlogParams): Promise<PostRecord> {
	const slug = assertValidSlug(form.slug)
	if (mode === 'edit' && originalSlug !== slug) throw new Error('编辑模式下不能修改现有文章的 slug')
	if (mode === 'edit' && form.version === undefined) throw new Error('缺少文章版本，请重新打开编辑页')
	if (!form.title.trim()) throw new Error('请填写文章标题')
	const publishedAt = form.date ? parsePublicationDate(form.date) : new Date().toISOString()
	if (!publishedAt) throw new Error('发布时间无效，请重新选择')

	const candidates = new Map(images.filter(image => image.type === 'file').map(image => [image.id, image]))
	if (cover?.type === 'file') candidates.set(cover.id, cover)
	const referenced = new Set<string>()
	rewriteLocalImages(form.md, id => {
		referenced.add(id)
		return undefined
	})
	if (cover?.type === 'file') referenced.add(cover.id)
	for (const id of referenced) {
		if (!candidates.has(id)) throw new Error('正文引用了已移除或未添加的本地图片，请重新插入该图片或删除引用')
	}

	const uploaded = new Map<string, string>()
	const failures: string[] = []
	await Promise.all(
		[...referenced].map(async id => {
			const image = candidates.get(id)!
			try {
				uploaded.set(id, await uploadAdminMedia({ kind: 'blog', slug }, image.file, image.hash))
			} catch (error) {
				failures.push(`${image.filename}：${error instanceof Error ? error.message : '上传失败'}`)
			}
		})
	)
	if (uploaded.size) onUploaded(uploaded)
	if (failures.length) throw new Error(`图片上传失败。${failures.join('；')}。处理后可重试保存。`)

	const payload = {
		slug,
		title: form.title,
		summary: form.summary,
		contentMd: rewriteLocalImages(form.md, id => uploaded.get(id)),
		coverUrl: cover?.type === 'file' ? uploaded.get(cover.id) : (cover?.url ?? null),
		category: form.category || null,
		tags: form.tags,
		status: form.hidden ? 'draft' : 'published',
		publishedAt,
		expectedVersion: mode === 'edit' ? form.version : undefined
	}
	const endpoint = mode === 'edit' ? `/api/admin/posts/${encodeURIComponent(slug)}` : '/api/admin/posts'
	const response = await fetch(endpoint, {
		method: mode === 'edit' ? 'PATCH' : 'POST',
		headers: { 'Content-Type': 'application/json' },
		credentials: 'same-origin',
		body: JSON.stringify(payload)
	})
	if (!response.ok) {
		const message = await responseError(response)
		throw new Error(response.status === 409 ? `${message}。当前稿件仍在编辑器，先复制修改的内容，再打开最新版合并。` : message)
	}

	const saved = (await response.json()) as PostRecord
	if (saved.slug !== slug || !Number.isSafeInteger(saved.version) || saved.version < 1 || !saved.date) {
		throw new Error('服务器未返回文章版本，请重新打开编辑页确认保存结果')
	}
	void Promise.allSettled([mutate('/api/posts'), mutate('/api/posts?scope=all'), mutate('/api/categories'), mutate(`/api/posts/${encodeURIComponent(slug)}`)])
	return saved
}
