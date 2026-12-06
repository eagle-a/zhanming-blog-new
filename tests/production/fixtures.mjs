import { test as base } from '@playwright/test'

export const stubPng = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAADUlEQVQImWNgYGBgAAAABQABh6FO1AAAAABJRU5ErkJggg==',
	'base64'
)

export const test = base.extend({
	page: async ({ page }, use) => {
		// The local production server runs without Blob credentials. Intercept
		// the browser request before the image optimizer can fetch private media.
		await page.route(
			url => url.pathname === '/_next/image' && url.searchParams.get('url')?.startsWith('/api/media/'),
			route => route.fulfill({ contentType: 'image/png', body: stubPng })
		)
		await use(page)
	}
})
