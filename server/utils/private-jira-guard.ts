import { createError, getHeader, getRequestURL, setHeader, type H3Event } from 'h3'

export function privateJiraEnabled(dev: boolean, environment = process.env) {
  return dev && environment.AX_PRIVATE_JIRA === '1' && !environment.VERCEL && !environment.CI
}
export function validLocalRequest(host: string, remote: string, origin?: string) {
  if (!/^127\.0\.0\.1:\d+$/.test(host)) return false
  // Nitro 개발 프록시는 socket 주소를 제공하지 않습니다. 실행 스크립트의
  // 127.0.0.1 바인딩과 Host/Origin 검사를 함께 사용하며 운영에서는 기능을 끕니다.
  if (remote && !['127.0.0.1', '::ffff:127.0.0.1', '::1'].includes(remote)) return false
  return !origin || origin === `http://${host}`
}
export function guardPrivateJira(event: H3Event) {
  if (!privateJiraEnabled(Boolean(import.meta.dev))) throw createError({ statusCode: 404, message: '사용할 수 없는 경로입니다.' })
  const host = getHeader(event, 'host') ?? ''
  // OAuth 후 외부 인증 사이트에서 돌아오는 최상위 GET은 허용합니다.
  // callback은 별도로 세션 쿠키와 일회용 state/PKCE를 검증합니다.
  const path = getRequestURL(event).pathname
  const oauthNavigation = event.method === 'GET' && getHeader(event, 'sec-fetch-mode') === 'navigate' && getHeader(event, 'sec-fetch-dest') === 'document' &&
    (path === '/api/private-jira/callback' || path === '/private-jira')
  if (!validLocalRequest(host, event.node.req.socket.remoteAddress ?? '', getHeader(event, 'origin')) ||
    (getHeader(event, 'sec-fetch-site') === 'cross-site' && !oauthNavigation)) {
    throw createError({ statusCode: 403, message: '로컬 앱에서만 사용할 수 있습니다.' })
  }
  if (event.method !== 'GET' && getHeader(event, 'origin') !== `http://${host}`) throw createError({ statusCode: 403, message: '요청 출처를 확인해 주세요.' })
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Referrer-Policy', 'no-referrer')
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  return `http://${host}`
}
