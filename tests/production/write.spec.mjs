import { expect, test } from '@playwright/test'
import { stubPng } from './fixtures.mjs'

test.use({ timezoneId: 'Asia/Shanghai' })

async function openEditor(page, path = '/write') {
	await page.goto(path)
	await page.getByLabel('管理员密码').fill('local-editor-regression')
	await page.getByRole('button', { name: '登录', exact: true }).click()
	await expect(page.getByPlaceholder('Markdown 内容')).toBeVisible()
}

test('saving repeatedly uses the version returned by the server and keeps later edits', async ({ page }) => {
	const createdAt = '2026-01-01T00:00:05.321Z'
	let finishFirstSave
	const firstSave = new Promise(resolve => {
		finishFirstSave = resolve
	})
	const submissions = []
	const pageErrors = []
	page.on('pageerror', error => pageErrors.push(error.message))
	await page.route(
		url => url.pathname.startsWith('/api/admin/posts'),
		async route => {
			const body = route.request().postDataJSON()
			submissions.push({ method: route.request().method(), ...body })
			const version = submissions.length
			if (version === 1) await firstSave
			if (version === 3) return route.fulfill({ status: 409, json: { error: '文章已被其他会话修改' } })
			await route.fulfill({ json: { slug: body.slug, date: body.publishedAt, status: body.status, version } })
		}
	)
	await openEditor(page)
	await expect(page).toHaveURL(/\/write$/)
	await page.getByPlaceholder('标题', { exact: true }).fill('QA article')
	const slug = page.getByPlaceholder('slug（xx-xx）')
	await slug.fill('qa-publish')
	const markdown = page.getByPlaceholder('Markdown 内容')
	await markdown.fill('First edit')
	await page.locator('input[accept=".md"]').setInputFiles({
		name: 'qa-publish.md',
		mimeType: 'text/markdown',
		buffer: Buffer.from(`---\nslug: qa-publish\ndate: ${createdAt}\n---\nFirst edit`)
	})
	await expect(page.locator('#publish-time')).toHaveValue('2026-01-01T08:00')
	await page.getByRole('button', { name: '发布', exact: true }).click()
	try {
		await expect.poll(() => submissions.length).toBe(1)
		await expect(slug).not.toBeEditable()
		await markdown.fill('Second edit')
	} finally {
		finishFirstSave()
	}
	await expect(page.getByRole('button', { name: '更新', exact: true })).toBeEnabled()
	await expect(markdown).toHaveValue('Second edit')
	await page.getByRole('button', { name: '更新', exact: true }).click()
	await expect.poll(() => submissions.length).toBe(2)
	await expect(page.getByRole('button', { name: '更新', exact: true })).toBeEnabled()
	await markdown.fill('Unsaved concurrent edit')
	await page.getByRole('button', { name: '更新', exact: true }).click()
	await expect(page.getByText(/当前稿件仍在编辑器/)).toBeVisible()
	await expect(markdown).toHaveValue('Unsaved concurrent edit')
	expect(submissions.map(({ method, expectedVersion, publishedAt }) => [method, expectedVersion, publishedAt])).toEqual([
		['POST', undefined, createdAt],
		['PATCH', 1, createdAt],
		['PATCH', 2, createdAt]
	])
	expect(submissions[1].contentMd).toBe('Second edit')
	expect(pageErrors).toEqual([])
})

test('scheduled publication requires confirmation and sends the editor timezone as an instant', async ({ page }) => {
	const requests = []
	await page.route('**/api/admin/posts', route => {
		const body = route.request().postDataJSON()
		requests.push(body)
		return route.fulfill({ json: { slug: body.slug, date: body.publishedAt, status: body.status, version: 1 } })
	})
	await openEditor(page)
	await page.getByPlaceholder('标题', { exact: true }).fill('Scheduled QA')
	await page.getByPlaceholder('slug（xx-xx）').fill('qa-schedule')
	await page.locator('#publish-time').fill('2099-12-06T10:00')
	await expect(page.locator('#publish-time-status')).toContainText('Asia/Shanghai')
	const publish = page.getByRole('button', { name: '发布', exact: true })
	page.once('dialog', dialog => dialog.dismiss())
	await publish.click()
	expect(requests).toHaveLength(0)
	page.once('dialog', dialog => dialog.accept())
	await publish.click()
	await expect(page.getByText(/已定时，将于本地时间/)).toBeVisible()
	expect(requests[0].publishedAt).toBe('2099-12-06T02:00:00.000Z')
})

test('an oversized image is rejected and retry uploads only the failed image', async ({ page }) => {
	const uploads = []
	const posts = []
	await page.route('**/api/admin/media/store', async route => {
		const filename = /filename="([^"]+)"/.exec(route.request().postData())[1]
		uploads.push(filename)
		if (filename === 'retry.png' && uploads.filter(file => file === filename).length === 1) {
			return route.fulfill({ status: 503, json: { error: 'Fixture upload unavailable' } })
		}
		return route.fulfill({ json: { url: `/api/media/blog/qa-media/${filename}` } })
	})
	await page.route('**/api/media/blog/qa-media/**', route => route.fulfill({ contentType: 'image/png', body: stubPng }))
	await page.route('**/api/admin/posts', route => {
		const body = route.request().postDataJSON()
		posts.push(body)
		return route.fulfill({ json: { slug: body.slug, date: body.publishedAt, status: body.status, version: 1 } })
	})
	await openEditor(page)
	await page.getByPlaceholder('标题', { exact: true }).fill('Media QA')
	await page.getByPlaceholder('slug（xx-xx）').fill('qa-media')
	const markdown = page.getByPlaceholder('Markdown 内容')
	await markdown.evaluate(
		(textarea, png) => {
			const data = new DataTransfer()
			data.items.add(new File([new Uint8Array(png)], 'ready.png', { type: 'image/png' }))
			data.items.add(new File([new Uint8Array([...png, 1])], 'retry.png', { type: 'image/png' }))
			data.items.add(new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'too-large.png', { type: 'image/png' }))
			textarea.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }))
		},
		[...stubPng]
	)
	await expect(page.getByText(/too-large\.png/)).toBeVisible()
	await expect(markdown).toHaveValue(/^!\[\]\(local-image:[\w-]+\)\n!\[\]\(local-image:[\w-]+\)$/)
	expect(uploads).toHaveLength(0)
	const publish = page.getByRole('button', { name: '发布', exact: true })
	await publish.click()
	await expect(page.getByText(/retry\.png：Fixture upload unavailable/)).toBeVisible()
	await expect(markdown).toHaveValue(/\/api\/media\/blog\/qa-media\/ready\.png.*\n.*local-image:/)
	expect(posts).toHaveLength(0)
	await publish.click()
	await expect(page.getByRole('button', { name: '更新', exact: true })).toBeEnabled()
	expect(uploads.sort()).toEqual(['ready.png', 'retry.png', 'retry.png'])
	expect(posts[0].contentMd).toBe('![](/api/media/blog/qa-media/ready.png)\n![](/api/media/blog/qa-media/retry.png)')
})
