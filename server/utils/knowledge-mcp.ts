import { isAbsolute, dirname } from 'node:path'
import { realpath, stat } from 'node:fs/promises'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js'
import { knowledgeRequestSchema, knowledgeResultSchemas, type KnowledgeRequest, type KnowledgeApiResult, type KnowledgeSuccess } from '../../shared/knowledge-mcp'
import { callKnowledgePreview } from './knowledge-preview'

export const knowledgeDisabled = { status: 'disabled' as const, message: '로컬 MCP 설정이 없어 실행하지 않았습니다' }
export const KNOWLEDGE_TIMEOUT_MS = 10_000
export const KNOWLEDGE_RESPONSE_BYTES = 1024 * 1024
export function knowledgeMcpEnabled(dev: boolean, environment: NodeJS.ProcessEnv = process.env) {
  return dev && !environment.VERCEL && !environment.VERCEL_ENV && !environment.CI && environment.NODE_ENV !== 'production' && Boolean(environment.KNOWLEDGE_MCP_ENTRY?.trim())
}
export function validKnowledgeRequest(host: string, remote: string, origin?: string, fetchSite?: string) {
  if (!/^(127\.0\.0\.1|localhost|\[::1\]):\d{1,5}$/.test(host)) return false
  if (remote && !['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(remote)) return false
  return origin === `http://${host}` && (!fetchSite || fetchSite === 'same-origin')
}
export function validKnowledgeEntry(entry: string) {
  return isAbsolute(entry) && !entry.startsWith('\\\\') && !entry.startsWith('//') && /\.(m?js)$/i.test(entry) && !/[\0\r\n]/.test(entry)
}
type Runner = (entry: string, request: KnowledgeRequest, signal: AbortSignal) => Promise<unknown>
class KnowledgeCallError extends Error { constructor(readonly code: string, message: string) { super(message) } }
const invalidResponse = () => new KnowledgeCallError('INVALID_RESPONSE', 'MCP 응답 형식을 확인하지 못했습니다.')

// 프로세스·연결은 호출마다 열고 닫으며 앱의 비밀 환경변수는 전달하지 않습니다.
export const runKnowledgeStdio: Runner = async (entry, request, signal) => {
  const resolved = await realpath(entry)
  if (signal.aborted) throw new Error('aborted')
  if (!validKnowledgeEntry(resolved) || !(await stat(resolved)).isFile()) throw new Error('entry')
  if (signal.aborted) throw new Error('aborted')
  const client = new Client({ name: 'ax-workhub-knowledge-local', version: '1.0.0' })
  const transport = new StdioClientTransport({ command: process.execPath, args: [resolved], cwd: dirname(resolved), env: {}, stderr: 'ignore', maxBufferSize: 2 * KNOWLEDGE_RESPONSE_BYTES })
  let closePromise: Promise<void> | undefined
  const close = () => closePromise ??= client.close().catch(() => {}).then(() => transport.close().catch(() => {}))
  const abort = () => { void close() }
  signal.addEventListener('abort', abort, { once: true })
  try {
    if (signal.aborted) throw new Error('aborted')
    await client.connect(transport, { timeout: KNOWLEDGE_TIMEOUT_MS, signal })
    const result = await client.callTool({ name: request.tool, arguments: request.arguments }, undefined, { timeout: KNOWLEDGE_TIMEOUT_MS, signal })
    if (Buffer.byteLength(JSON.stringify(result), 'utf8') > KNOWLEDGE_RESPONSE_BYTES) throw new KnowledgeCallError('RESPONSE_TOO_LARGE', '응답이 너무 큽니다. 조회 범위나 깊이를 줄여 주세요.')
    const parsed = knowledgeResultSchemas[request.tool].safeParse(result.structuredContent)
    if (!parsed.success || Boolean(result.isError) !== !parsed.data.ok) throw invalidResponse()
    return parsed.data
  } finally { signal.removeEventListener('abort', abort); await close() }
}

let activeCalls = 0
export async function callKnowledgeMcp(input: unknown, options: {
  dev: boolean; environment?: NodeJS.ProcessEnv; run?: Runner; timeoutMs?: number
}): Promise<KnowledgeApiResult> {
  const environment = options.environment ?? process.env
  const request = knowledgeRequestSchema.safeParse(input)
  if (!request.success) return { status: 'error', code: 'INVALID_ARGUMENT', message: 'Tool과 조회 조건을 확인해 주세요. 깊이는 1~6까지입니다.' }
  if (!knowledgeMcpEnabled(options.dev, environment)) return callKnowledgePreview(request.data)
  const entry = environment.KNOWLEDGE_MCP_ENTRY!.trim()
  if (!validKnowledgeEntry(entry)) return { status: 'error', code: 'INVALID_CONFIG', message: '서버의 로컬 MCP 파일 설정을 확인해 주세요.' }
  if (activeCalls >= 2) return { status: 'error', code: 'BUSY', message: '다른 조회가 실행 중입니다. 잠시 후 다시 시도해 주세요.' }
  activeCalls++
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new KnowledgeCallError('TIMEOUT', 'MCP 호출 시간이 초과되었습니다. 다시 시도해 주세요.')) }, options.timeoutMs ?? KNOWLEDGE_TIMEOUT_MS)
    })
    // 시간 초과 응답 후에도 자식 종료가 끝나기 전에는 실행 슬롯을 반환하지 않습니다.
    const operation = Promise.resolve().then(() => (options.run ?? runKnowledgeStdio)(entry, request.data, controller.signal)).finally(() => { activeCalls-- })
    const result = await Promise.race([operation, timeout])
    if (Buffer.byteLength(JSON.stringify(result) ?? '', 'utf8') > KNOWLEDGE_RESPONSE_BYTES) throw new KnowledgeCallError('RESPONSE_TOO_LARGE', '응답이 너무 큽니다. 조회 범위나 깊이를 줄여 주세요.')
    const parsed = knowledgeResultSchemas[request.data.tool].safeParse(result)
    if (!parsed.success) throw invalidResponse()
    if (!parsed.data.ok) {
      const messages: Record<string, string> = { NOT_FOUND: '해당 ID를 찾지 못했습니다.', INVALID_ARGUMENT: 'Tool 입력을 확인해 주세요.', RESPONSE_TOO_LARGE: '응답이 너무 큽니다. 조회 범위나 깊이를 줄여 주세요.', DATA_UNAVAILABLE: 'MCP 데이터를 읽지 못했습니다.', INTERNAL_ERROR: 'MCP 서버에서 조회를 처리하지 못했습니다.' }
      return { status: 'error', code: parsed.data.error.code, message: messages[parsed.data.error.code]! }
    }
    return { status: 'success', mode: 'local-stdio', tool: request.data.tool, input: request.data.arguments, result: parsed.data } as KnowledgeSuccess & { mode: 'local-stdio' }
  } catch (error) {
    if (controller.signal.aborted) return { status: 'error', code: 'TIMEOUT', message: 'MCP 호출 시간이 초과되었습니다. 다시 시도해 주세요.' }
    if (error instanceof KnowledgeCallError) return { status: 'error', code: error.code, message: error.message }
    return { status: 'error', code: 'CONNECTION_FAILED', message: '로컬 MCP 서버를 호출하지 못했습니다. 서버 빌드와 로컬 설정을 확인해 주세요.' }
  } finally { if (timer) clearTimeout(timer); controller.abort() }
}
