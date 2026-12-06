import { test, expect } from '@playwright/test'
import { publicPagePaths } from '../../src/lib/public-page-paths.ts'

test('public pages listed in the sitemap declare their own canonical URLs', async ({ request }) => {
	let canonicalOrigin
	for (const path of publicPagePaths) {
		const response = await request.get(path)
		expect(response.status(), path).toBe(200)
		const html = await response.text()
		const canonicalLinks = [...html.matchAll(/<link\b[^>]*\brel="canonical"[^>]*\bhref="([^"]+)"[^>]*>/g)]
		expect(canonicalLinks, path).toHaveLength(1)
		const url = new URL(canonicalLinks[0][1])
		canonicalOrigin ??= url.origin
		expect(url.href, path).toBe(new URL(path, canonicalOrigin).href)
	}
})
