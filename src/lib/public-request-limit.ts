import { isIP } from 'node:net'

const WINDOW_MS = 60_000

export function createPublicRequestLimit({ perClient, perProcess }: { perClient: number; perProcess: number }) {
	let windowEndsAt = 0
	let total = 0
	const clients = new Map<string, number>()

	return function limit(request: Request, now = Date.now()): Response | null {
		if (now >= windowEndsAt) {
			windowEndsAt = now + WINDOW_MS
			total = 0
			clients.clear()
		}

		const forwarded = process.env.VERCEL === '1' ? (request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ?? '') : ''
		const client = isIP(forwarded) ? forwarded : ''
		const count = client ? (clients.get(client) ?? 0) : 0
		if (total >= perProcess || count >= perClient) {
			return Response.json(
				{ error: '请求过于频繁，请稍后再试' },
				{ status: 429, headers: { 'Cache-Control': 'no-store', 'Retry-After': String(Math.ceil((windowEndsAt - now) / 1000)) } }
			)
		}

		total++
		if (client) clients.set(client, count + 1)
		return null
	}
}
