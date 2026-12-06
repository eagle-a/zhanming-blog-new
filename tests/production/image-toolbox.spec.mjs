import { expect } from '@playwright/test'
import sharp from 'sharp'
import { test } from './fixtures.mjs'

const png = await sharp({ create: { width: 16, height: 16, channels: 3, background: '#f00' } })
	.png()
	.toBuffer()
const validImage = name => ({ name, mimeType: 'image/png', buffer: png })

test('a damaged image reports its name while a valid PNG can still be converted and downloaded', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 844 })
	const errors = []
	page.on('pageerror', error => errors.push(error.message))
	await page.goto('/image-toolbox')
	await page
		.locator('input[type=file]')
		.setInputFiles([validImage('valid.png'), { name: 'damaged.png', mimeType: 'image/png', buffer: Buffer.from('invalid') }])
	await expect(page.getByRole('alert').filter({ hasText: 'damaged.png' })).toBeVisible()
	const row = page.getByRole('listitem').filter({ hasText: 'valid.png' })
	await row.getByRole('button', { name: '转换', exact: true }).click()
	const downloadPromise = page.waitForEvent('download')
	await row.getByRole('button', { name: '下载', exact: true }).click()
	const download = await downloadPromise
	expect(download.suggestedFilename()).toBe('valid.webp')
	expect((await sharp(await download.path()).metadata()).format).toBe('webp')
	expect(errors).toEqual([])
})

test('removing an image during conversion cannot attach the output to the next row', async ({ page }) => {
	await page.addInitScript(() => {
		const encode = HTMLCanvasElement.prototype.toBlob
		HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
			if (type !== 'image/webp') return encode.call(this, callback, type, quality)
			window.finishWebpConversion = () =>
				new Promise(resolve => {
					HTMLCanvasElement.prototype.toBlob = encode
					encode.call(
						this,
						blob => {
							callback(blob)
							resolve()
						},
						type,
						quality
					)
				})
		}
	})
	await page.goto('/image-toolbox')
	await page.locator('input[type=file]').setInputFiles([validImage('first.png'), validImage('second.png')])
	const first = page.getByRole('listitem').filter({ hasText: 'first.png' })
	const second = page.getByRole('listitem').filter({ hasText: 'second.png' })
	await first.getByRole('button', { name: '转换', exact: true }).click()
	await page.waitForFunction(() => typeof window.finishWebpConversion === 'function')
	await first.getByRole('button', { name: '移除', exact: true }).click()
	await expect(first).toHaveCount(0)
	await page.evaluate(() => window.finishWebpConversion())
	await expect(second.getByRole('button', { name: '转换', exact: true })).toBeEnabled()
	await expect(second.getByRole('button', { name: '下载', exact: true })).toHaveCount(0)
})
