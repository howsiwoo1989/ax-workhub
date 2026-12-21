import { randomBytes, timingSafeEqual } from 'node:crypto'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { UnauthorizedError, type OAuthClientProvider } from '@modelcontextprotocol/sdk/client/auth.js'
import type { OAuthClientInformationMixed, OAuthTokens } from '@modelcontextprotocol/sdk/shared/auth.js'
import { createError, deleteCookie, getCookie, setCookie, type H3Event } from 'h3'
import { guardPrivateJira } from './private-jira-guard'
import { jiraFields, createJiraPageSchema, mapJiraIssues, unwrapMcpResult, safeJiraShape, safeJiraValidation } from '../../shared/private-jira'
import { readPrivateJiraSettings, type PrivateJiraSettings } from './private-jira-settings'
import { PrivateJiraError } from '../../shared/private-jira-errors'

const endpoint = new URL('https://mcp.atlassian.com/v2/mcp')
const allowedOrigins = new Set([endpoint.origin, 'https://auth.atlassian.com'])
const cookie = 'ax-private-jira'
const nonce = () => randomBytes(32).toString('base64url')
export class MemoryOAuthProvider implements OAuthClientProvider {
  registration?: OAuthClientInformationMixed
  savedTokens?: OAuthTokens
  verifier = ''
  authorizationUrl = ''
  stateValue = nonce()
  active = true
  constructor(public redirectUrl: string) {}
  get clientMetadata() { return { client_name: 'AX WorkHub 로컬', redirect_uris: [this.redirectUrl], grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none' as const, scope: 'read:me read:jira:agent-interface search:jira:agent-interface offline_access' } }
  state() { return this.stateValue }
  clientInformation() { return this.registration }
  saveClientInformation(value: OAuthClientInformationMixed) { if (this.active) this.registration = value }
  tokens() { return this.savedTokens }
  saveTokens(value: OAuthTokens) { if (this.active) this.savedTokens = value }
  redirectToAuthorization(url: URL) {
    if (!allowedOrigins.has(url.origin)) throw new Error('인증 주소 확인 필요')
    if (this.active) this.authorizationUrl = url.toString()
  }
  saveCodeVerifier(value: string) { if (this.active) this.verifier = value }
  codeVerifier() { if (!this.verifier) throw new Error('인증을 다시 시작해 주세요.'); return this.verifier }
  invalidateCredentials(scope: string) {
    if (scope === 'all' || scope === 'tokens') this.savedTokens = undefined
    if (scope === 'all' || scope === 'client') this.registration = undefined
    if (scope === 'all' || scope === 'verifier') this.verifier = ''
  }
  clear() { this.active = false; this.invalidateCredentials('all'); this.authorizationUrl = ''; this.stateValue = '' }
}
type Snapshot = ReturnType<typeof mapJiraIssues> & { dataAsOf: string; complete: boolean }
type Session = { provider: MemoryOAuthProvider; origin: string; client?: Client; transport?: StreamableHTTPClientTransport; tool?: string; snapshot?: Snapshot; busy: boolean; closed: boolean; authStarted?: number }
const sessions = new Map<string, Session>()
export function destroySession(id: string) {
  const session = sessions.get(id)
  if (!session) return
  sessions.delete(id)
  session.closed = true
  session.snapshot = undefined
  session.provider.clear()
  void session.client?.close().catch(() => {})
  void session.transport?.close().catch(() => {})
}

export function privateSession(event: H3Event, create = false) {
  const origin = guardPrivateJira(event)
  let id = getCookie(event, cookie) ?? ''
  let session = sessions.get(id)
  if (session && session.origin !== origin) { destroySession(id); session = undefined }
  if (!session && create) {
    if (sessions.size >= 10) throw createError({ statusCode: 429, message: '연결 수를 줄인 후 다시 시도해 주세요.' })
    id = nonce()
    session = { origin, provider: new MemoryOAuthProvider(`${origin}/api/private-jira/callback`), busy: false, closed: false }
    sessions.set(id, session)
  }
  if (!session) throw createError({ statusCode: 401, message: '로컬 연결을 다시 시작해 주세요.', data: { code: 'SESSION_REQUIRED' } })
  if (create) {
    // 고정 만료 시간을 두지 않는 브라우저 세션 쿠키를 사용합니다. 토큰은 서버 메모리에만 둡니다.
    setCookie(event, cookie, id, { httpOnly: true, sameSite: 'lax', path: '/' })
    deleteCookie(event, cookie, { path: '/api/private-jira' })
  }
  return { id, session }
}
export function checkOAuthState(session: Session, supplied: string) {
  const expected = session.provider.stateValue
  return !!session.authStarted && Date.now() - session.authStarted < 10 * 60_000 && /^[A-Za-z0-9_-]{43}$/.test(supplied) && supplied.length === expected.length && timingSafeEqual(Buffer.from(supplied), Buffer.from(expected))
}
const boundedFetch: typeof fetch = (input, init) => {
  const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
  if (!allowedOrigins.has(url.origin)) throw new Error('허용되지 않은 MCP 주소')
  return fetch(input, { ...init, redirect: 'error', signal: init?.signal ? AbortSignal.any([init.signal, AbortSignal.timeout(30_000)]) : AbortSignal.timeout(30_000) })
}
function newTransport(session: Session) { return new StreamableHTTPClientTransport(endpoint, { authProvider: session.provider, fetch: boundedFetch, reconnectionOptions: { maxRetries: 0, maxReconnectionDelay: 1000, initialReconnectionDelay: 1000, reconnectionDelayGrowFactor: 1 } }) }
async function connect(session: Session) {
  const client = new Client({ name: 'ax-workhub-local', version: '0.1.0' }, { capabilities: {} })
  const transport = newTransport(session)
  session.client = client; session.transport = transport
  await client.connect(transport, { timeout: 30_000 })
  let cursor: string | undefined
  for (let page = 0; page < 10; page++) {
    const tools = await client.listTools(cursor ? { cursor } : {}, { timeout: 30_000 })
    const tool = tools.tools.find(tool => tool.name.toLowerCase() === 'searchjiraissuesusingjql')
    if (tool) { session.tool = tool.name; return }
    if (!tools.nextCursor) break
    cursor = tools.nextCursor
  }
  throw new Error('읽기 검색 도구를 찾지 못했습니다.')
}
export async function beginOAuth(session: Session) {
  session.snapshot = undefined
  await session.client?.close().catch(() => {})
  session.provider.stateValue = nonce()
  session.provider.authorizationUrl = ''
  session.authStarted = Date.now()
  try { await connect(session); return { connected: true, authorizationUrl: '' } }
  catch (error) {
    if (error instanceof UnauthorizedError && session.provider.authorizationUrl) return { connected: false, authorizationUrl: session.provider.authorizationUrl }
    throw error
  }
}
export async function finishOAuth(session: Session, code: string) {
  const transport = newTransport(session)
  try { await transport.finishAuth(code) } finally { await transport.close().catch(() => {}) }
  session.provider.stateValue = ''
  session.provider.verifier = ''
  await session.client?.close().catch(() => {})
  await connect(session)
}
export async function loadJira(session: Session, full: boolean, config?: PrivateJiraSettings) {
  // 재조회 실패 후 이전 결과가 최신 결과처럼 일반 화면에 남지 않게 합니다.
  session.snapshot = undefined
  if (!session.client || !session.tool || session.closed) throw new PrivateJiraError('SESSION_REQUIRED')
  const settings = config ?? readPrivateJiraSettings()
  const jiraPageSchema = createJiraPageSchema(settings.projectKey)
  const jiraJql = `project = ${settings.projectKey} ORDER BY updated DESC, key ASC`
  const rows: unknown[] = []
  let nextPageToken: string | undefined
  const tokens = new Set<string>()
  let complete = false
  for (let page = 0; page < (full ? 50 : 1); page++) {
    if (session.closed) throw new PrivateJiraError('SESSION_REQUIRED')
    const result = await session.client.callTool({ name: session.tool, arguments: {
      cloudId: settings.site, jql: jiraJql, fields: jiraFields, maxResults: full ? 100 : 20,
      view: 'full', ...(nextPageToken ? { nextPageToken } : {}),
    } }, undefined, { timeout: 30_000 })
    if (result.isError) throw new PrivateJiraError('JIRA_QUERY_FAILED')
    let payload: unknown
    let parsed: ReturnType<typeof jiraPageSchema.parse>
    try {
      payload = unwrapMcpResult(result)
      parsed = jiraPageSchema.parse(payload)
    } catch (error) {
      console.info('JIRA_CONTRACT', JSON.stringify({ shape: safeJiraShape(payload ?? result), validation: safeJiraValidation(error) }))
      throw error
    }
    rows.push(...parsed.issues)
    if (parsed.isLast) { complete = true; break }
    if (tokens.has(parsed.nextPageToken!)) throw new PrivateJiraError('JIRA_INCOMPLETE')
    nextPageToken = parsed.nextPageToken!
    tokens.add(nextPageToken)
  }
  if (full && !complete) throw new PrivateJiraError('JIRA_INCOMPLETE')
  const snapshot = { ...mapJiraIssues(rows, settings.projectKey), complete, dataAsOf: new Date().toISOString() }
  if (session.closed) throw new PrivateJiraError('SESSION_REQUIRED')
  session.snapshot = snapshot
  console.info('JIRA_QUERY_OK', JSON.stringify({ count: snapshot.issues.length, complete: snapshot.complete }))
  return snapshot
}
export async function exclusive<T>(session: Session, action: () => Promise<T>) {
  if (session.busy) throw createError({ statusCode: 409, message: '진행 중인 요청이 있습니다.', data: { code: 'REQUEST_BUSY' } })
  session.busy = true
  try { return await action() } finally { session.busy = false }
}
