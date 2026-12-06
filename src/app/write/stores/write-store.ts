import { create } from 'zustand'
import { toast } from 'sonner'
import { hashFileSHA256 } from '@/lib/file-utils'
import { adminImageError } from '@/lib/admin-image-policy'
import { loadBlog } from '@/lib/load-blog'
import { usePreviewStore } from './preview-store'
import type { PublishForm, ImageItem } from '../types'

type WriteStore = {
	// Mode state
	mode: 'create' | 'edit'
	originalSlug: string | null
	session: number
	setMode: (mode: 'create' | 'edit', originalSlug?: string) => void

	// Form state
	form: PublishForm
	updateForm: (updates: Partial<PublishForm>) => void
	setForm: (form: PublishForm) => void

	// Image state
	images: ImageItem[]
	addUrlImage: (url: string) => void
	addFiles: (files: FileList | File[]) => Promise<ImageItem[]>
	deleteImage: (id: string) => void

	// Cover state
	cover: ImageItem | null
	setCover: (cover: ImageItem | null) => void

	// Publish state
	loading: boolean
	setLoading: (loading: boolean) => void

	// Load blog for editing
	loadBlogForEdit: (slug: string) => Promise<void>

	// Reset to create mode
	reset: () => void
}

const initialForm: PublishForm = {
	slug: '',
	title: '',
	md: '',
	tags: [],
	date: '',
	summary: '',
	hidden: false,
	category: '',
	version: undefined
}

export const useWriteStore = create<WriteStore>((set, get) => ({
	// Mode state
	mode: 'create',
	originalSlug: null,
	session: 0,
	setMode: (mode, originalSlug) => set({ mode, originalSlug: originalSlug || null }),

	// Form state
	form: { ...initialForm },
	updateForm: updates => set(state => ({ form: { ...state.form, ...updates } })),
	setForm: form => set({ form }),

	// Image state
	images: [],
	addUrlImage: url => {
		const { images } = get()
		const exists = images.some(it => it.type === 'url' && it.url === url)
		if (exists) {
			toast.info('该图片已在列表中')
			return
		}
		const id = Math.random().toString(36).slice(2, 10)
		set(state => ({ images: [{ id, type: 'url', url }, ...state.images] }))
	},
	addFiles: async (files: FileList | File[]) => {
		const session = get().session
		const failures: string[] = []
		const computed = await Promise.all(
			Array.from(files, async file => {
				const issue = adminImageError(file.name, file.size)
				if (issue) {
					failures.push(`${file.name}：${issue}`)
					return null
				}
				try {
					return { file, hash: await hashFileSHA256(file) }
				} catch {
					failures.push(`${file.name}：无法读取文件`)
					return null
				}
			})
		)
		if (get().session !== session) return []
		const { images } = get()
		const byHash = new Map(images.flatMap(item => (item.type === 'file' && item.hash ? [[item.hash, item] as const] : [])))
		const added: ImageItem[] = []
		const selected = new Set<ImageItem>()
		for (const result of computed) {
			if (!result) continue
			const { file, hash } = result
			let item = byHash.get(hash)
			if (!item) {
				item = { id: crypto.randomUUID(), type: 'file', file, previewUrl: URL.createObjectURL(file), filename: file.name, hash }
				byHash.set(hash, item)
				added.push(item)
			}
			selected.add(item)
		}
		if (added.length) set({ images: [...added, ...images] })
		if (failures.length) toast.error('部分图片无法添加', { description: failures.join('；') })
		return [...selected]
	},
	deleteImage: id => {
		const target = get().images.find(it => it.id === id)
		if (target?.type === 'file') URL.revokeObjectURL(target.previewUrl)
		set(state => ({
			images: state.images.filter(it => it.id !== id),
			cover: state.cover?.id === id ? null : state.cover
		}))
	},

	// Cover state
	cover: null,
	setCover: cover => set({ cover }),

	// Publish state
	loading: false,
	setLoading: loading => set({ loading }),

	// Load blog for editing
	loadBlogForEdit: async (slug: string) => {
		get().reset()
		const { session } = get()
		try {
			set({ loading: true })
			const blog = await loadBlog(slug)
			if (get().session !== session) return

			// Parse images from markdown
			const images: ImageItem[] = []
			const imageRegex = /!\[.*?\]\((.*?)\)/g
			let match
			while ((match = imageRegex.exec(blog.markdown)) !== null) {
				const url = match[1]
				// Skip cover image and only collect content images
				if (url && url !== blog.cover && !url.startsWith('local-image:')) {
					// Check if already added
					if (!images.some(img => img.type === 'url' && img.url === url)) {
						const id = Math.random().toString(36).slice(2, 10)
						images.push({ id, type: 'url', url })
					}
				}
			}

			// Set cover
			let cover: ImageItem | null = null
			if (blog.cover) {
				const coverId = Math.random().toString(36).slice(2, 10)
				cover = { id: coverId, type: 'url', url: blog.cover }
			}

			// Set form
			set({
				mode: 'edit',
				originalSlug: slug,
				form: {
					slug,
					title: blog.config.title || '',
					md: blog.markdown,
					tags: blog.config.tags || [],
					date: blog.config.date || '',
					summary: blog.config.summary || '',
					hidden: blog.config.hidden || false,
					category: blog.config.category || '',
					version: blog.version
				},
				images,
				cover,
				loading: false
			})

			toast.success('博客加载成功')
		} catch (err) {
			if (get().session !== session) return
			console.error('Failed to load blog:', err)
			toast.error(err instanceof Error ? err.message : '加载博客失败')
			set({ loading: false })
		}
	},

	// Reset to create mode
	reset: () => {
		usePreviewStore.getState().closePreview()
		// Revoke object URLs
		const { images, cover } = get()
		for (const img of images) {
			if (img.type === 'file') {
				URL.revokeObjectURL(img.previewUrl)
			}
		}
		if (cover?.type === 'file') {
			URL.revokeObjectURL(cover.previewUrl)
		}

		set({
			mode: 'create',
			originalSlug: null,
			session: get().session + 1,
			form: { ...initialForm },
			images: [],
			cover: null,
			loading: false
		})
	}
}))
