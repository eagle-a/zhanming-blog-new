export async function readLimitedRequestBody(request: Request, maxBytes: number): Promise<Buffer | null> {
	const length = request.headers.get('content-length')
	if (length && /^\d+$/.test(length) && Number(length) > maxBytes) return null
	if (!request.body) return Buffer.alloc(0)

	const reader = request.body.getReader()
	const chunks: Uint8Array[] = []
	let total = 0
	try {
		while (true) {
			const { done, value } = await reader.read()
			if (done) return Buffer.concat(chunks, total)
			total += value.byteLength
			if (total > maxBytes) {
				void reader.cancel().catch(() => {})
				return null
			}
			chunks.push(value)
		}
	} finally {
		reader.releaseLock()
	}
}
