import { readLimitedRequestBody } from '@/lib/limited-request-body'
import { createPublicRequestLimit } from '@/lib/public-request-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_REPORT_BYTES = 32 * 1024
const limitReportRequests = createPublicRequestLimit({ perClient: 30, perProcess: 240 })

function asRecord(value: unknown): Record<string, unknown> | null {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null
	return value as Record<string, unknown>
}

function safeUrl(value: unknown): string | null {
	if (typeof value !== 'string') return null
	try {
		const url = new URL(value)
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return url.protocol
		return `${url.origin}${url.pathname}`.slice(0, 500)
	} catch {
		return /^(inline|eval|wasm-eval|self)$/.test(value) ? value : null
	}
}

export async function POST(request: Request): Promise<Response> {
	const limited = limitReportRequests(request)
	if (limited) return limited

	try {
		const body = await readLimitedRequestBody(request, MAX_REPORT_BYTES)
		if (!body) return new Response(null, { status: 413 })

		const parsed: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(body))
		const entry = Array.isArray(parsed) ? parsed.map(asRecord).find(item => item?.type === 'csp-violation') : asRecord(parsed)
		const report = entry && (asRecord(entry['csp-report']) ?? asRecord(entry.body) ?? entry)
		if (!report) return new Response(null, { status: 400 })

		const directive = report['violated-directive'] ?? report.effectiveDirective
		if (typeof directive !== 'string' || !directive) return new Response(null, { status: 400 })
		console.info('csp-violation', {
			documentUri: safeUrl(report['document-uri'] ?? report.documentURL),
			blockedUri: safeUrl(report['blocked-uri'] ?? report.blockedURL),
			violatedDirective: directive.slice(0, 120),
			disposition: typeof report.disposition === 'string' ? report.disposition.slice(0, 30) : ''
		})
	} catch {
		return new Response(null, { status: 400 })
	}
	return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } })
}
