import assert from 'node:assert/strict'
import test from 'node:test'
import { readLimitedRequestBody } from '../src/lib/limited-request-body.ts'
import { createPublicRequestLimit } from '../src/lib/public-request-limit.ts'

const url = 'https://blog.example/api/check'

function requestWithStream(stream: ReadableStream<Uint8Array>, headers?: HeadersInit) {
	const options: RequestInit & { duplex: 'half' } = { method: 'POST', body: stream, duplex: 'half', headers }
	return new Request(url, options)
}

test('accepts the body at the byte limit, including UTF-8 split across chunks', async () => {
	const bytes = new TextEncoder().encode('文')
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(bytes.subarray(0, 1))
			controller.enqueue(bytes.subarray(1))
			controller.close()
		}
	})

	const body = await readLimitedRequestBody(requestWithStream(stream), 3)
	assert.equal(body?.toString(), '文')
})

test('enforces bytes without Content-Length and cancels an oversized stream', async () => {
	let cancelled = false
	const stream = new ReadableStream<Uint8Array>({
		start(controller) {
			controller.enqueue(new Uint8Array(2))
			controller.enqueue(new Uint8Array(2))
		},
		cancel() {
			cancelled = true
		}
	})

	assert.equal(await readLimitedRequestBody(requestWithStream(stream), 3), null)
	assert.equal(cancelled, true)
})

test('rejects a declared oversized body before attaching a stream reader', async () => {
	const stream = new ReadableStream<Uint8Array>()
	const request = requestWithStream(stream, { 'content-length': '99' })
	assert.equal(await readLimitedRequestBody(request, 3), null)
	assert.equal(request.bodyUsed, false)
})

test('limits clients and the process, and resets the budget after the window', t => {
	const originalVercel = process.env.VERCEL
	process.env.VERCEL = '1'
	t.after(() => {
		if (originalVercel === undefined) delete process.env.VERCEL
		else process.env.VERCEL = originalVercel
	})

	const limit = createPublicRequestLimit({ perClient: 1, perProcess: 2 })
	const request = (ip: string) => new Request(url, { headers: { 'x-vercel-forwarded-for': ip } })
	const first = request('192.0.2.1')
	assert.equal(limit(first, 1000), null)
	const refused = limit(first, 2000)
	assert.equal(refused?.status, 429)
	assert.equal(refused?.headers.get('Retry-After'), '59')
	assert.equal(limit(request('192.0.2.2'), 2000), null)
	assert.equal(limit(request('192.0.2.3'), 2000)?.status, 429)
	assert.equal(limit(first, 61000), null)
})
