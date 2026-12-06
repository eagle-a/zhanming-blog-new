'use client'

import { hashFileSHA256 } from '@/lib/file-utils'
import { adminImageError } from '@/lib/admin-image-policy'

export type AdminMediaTarget = { kind: 'blog'; slug: string } | { kind: 'content'; namespace: string }

async function responseError(response: Response): Promise<string> {
	try {
		const body = (await response.json()) as { error?: string }
		return body.error || '图片上传失败'
	} catch {
		return '图片上传失败'
	}
}

/**
 * Upload an administrator image through `/api/admin/media/store` and return its
 * `/api/media/...` URL. The route stores the bytes server-side, so this works
 * without the `BLOB_READ_WRITE_TOKEN` that client uploads require.
 */
export async function uploadAdminMedia(target: AdminMediaTarget, file: File, sha256?: string): Promise<string> {
	const issue = adminImageError(file.name, file.size)
	if (issue) throw new Error(issue)
	const checksum = sha256 ?? (await hashFileSHA256(file))
	const form = new FormData()
	form.append('kind', target.kind)
	if (target.kind === 'blog') form.append('slug', target.slug)
	else form.append('namespace', target.namespace)
	form.append('file', file.name)
	form.append('sha256', checksum)
	form.append('bytes', file, file.name)

	const response = await fetch('/api/admin/media/store', { method: 'POST', body: form, credentials: 'same-origin' })
	if (!response.ok) throw new Error(await responseError(response))
	const { url } = (await response.json()) as { url?: unknown }
	if (typeof url !== 'string' || !url.startsWith('/api/media/')) throw new Error('上传响应缺少有效的图片地址')
	return url
}
