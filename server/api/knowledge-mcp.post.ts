import { createError, getHeader, readBody, setHeader } from 'h3'
import { callKnowledgeMcp, knowledgeMcpEnabled, validKnowledgeRequest } from '../utils/knowledge-mcp'

export default defineEventHandler(async event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  if (knowledgeMcpEnabled(Boolean(import.meta.dev)) && !validKnowledgeRequest(getHeader(event, 'host') ?? '', event.node.req.socket.remoteAddress ?? '', getHeader(event, 'origin'), getHeader(event, 'sec-fetch-site'))) {
    throw createError({ statusCode: 403, message: '로컬 앱에서만 조회할 수 있습니다.' })
  }
  if (Number(getHeader(event, 'content-length') ?? 0) > 8192) return { status: 'error' as const, code: 'INVALID_ARGUMENT', message: '조회 입력이 너무 큽니다.' }
  return callKnowledgeMcp(await readBody(event).catch(() => undefined), { dev: Boolean(import.meta.dev) })
})
