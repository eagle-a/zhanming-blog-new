import { z } from 'zod'
import { agentPostSubmissionSchema } from '@/lib/agent-submission-validation'
import { explicitPublicationDate } from '@/lib/post-validation'
import { createPostSubmissionWithTicket } from '@/lib/submissions-repository'
import { routeErrorResponse } from '@/lib/route-errors'
import { readSubmissionTicketAuthorization } from '@/lib/submission-ticket'
import { assertWritableEnvironment } from '@/lib/admin-auth'
import { readLimitedRequestBody } from '@/lib/limited-request-body'
import { createPublicRequestLimit } from '@/lib/public-request-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const idempotencyKeySchema = z
	.string()
	.trim()
	.min(8)
	.max(200)
	.regex(/^[A-Za-z0-9._:-]+$/, 'Idempotency-Key 格式无效')
const MAX_BODY_BYTES = 2_100_000
const limitSubmissionRequests = createPublicRequestLimit({ perClient: 30, perProcess: 300 })

export async function POST(request: Request): Promise<Response> {
	try {
		assertWritableEnvironment()
		const limited = limitSubmissionRequests(request)
		if (limited) return limited
		const mediaType = request.headers.get('content-type')?.split(';', 1)[0]?.trim().toLowerCase()
		if (mediaType !== 'application/json') return Response.json({ error: 'Content-Type 必须是 application/json' }, { status: 415 })
		const ticket = readSubmissionTicketAuthorization(request)
		const idempotencyKey = idempotencyKeySchema.parse(request.headers.get('idempotency-key'))
		const rawBody = await readLimitedRequestBody(request, MAX_BODY_BYTES)
		if (!rawBody) return Response.json({ error: '请求体过大' }, { status: 413 })
		let bodyText: string
		try {
			bodyText = new TextDecoder('utf-8', { fatal: true }).decode(rawBody)
		} catch {
			return Response.json({ error: '请求正文必须是有效 UTF-8' }, { status: 400 })
		}
		const input = agentPostSubmissionSchema.extend({ publishedAt: explicitPublicationDate }).parse(JSON.parse(bodyText))
		const result = await createPostSubmissionWithTicket(ticket, input, idempotencyKey)
		return Response.json(result, { status: 202, headers: { 'Cache-Control': 'no-store' } })
	} catch (error) {
		return routeErrorResponse(error)
	}
}
