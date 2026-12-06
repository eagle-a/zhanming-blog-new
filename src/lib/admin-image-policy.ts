import { extensionFromFileName } from './static-media-migration.ts'

export const MAX_ADMIN_MEDIA_BYTES = 4 * 1024 * 1024

export function adminImageError(filename: string, size: number): string | null {
	if (!extensionFromFileName(filename)) return '仅支持 PNG、JPG、WebP、AVIF 和 GIF 图片'
	if (size === 0) return '图片文件为空'
	if (size > MAX_ADMIN_MEDIA_BYTES) return `图片超过 ${MAX_ADMIN_MEDIA_BYTES / 1024 / 1024} MiB，请先压缩`
	return null
}
