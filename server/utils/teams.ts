import { teamsSendSchema } from '../../shared/teams'

export function teamsEnabled(dev: boolean, environment: NodeJS.ProcessEnv = process.env) {
  return dev && !environment.VERCEL && !environment.CI && Boolean(environment.TEAMS_WEBHOOK_URL?.trim())
}

export function teamsPayload(message: string) {
  return {
    type: 'message',
    attachments: [{
      contentType: 'application/vnd.microsoft.card.adaptive',
      contentUrl: null,
      content: {
        $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
        type: 'AdaptiveCard', version: '1.2',
        body: [{ type: 'TextBlock', text: message, wrap: true }],
      },
    }],
  }
}

export async function sendTeams(input: unknown, options: {
  dev: boolean; environment?: NodeJS.ProcessEnv; fetcher?: typeof fetch
}) {
  const parsed = teamsSendSchema.safeParse(input)
  if (!parsed.success) return { status: 'failed' as const, reason: '채널 전송 확인과 메시지(1~5,000자)를 확인해 주세요.' }
  const environment = options.environment ?? process.env
  if (!teamsEnabled(options.dev, environment)) {
    return { status: 'mock' as const, reason: 'Mock 발송 완료: 로컬 전용 설정이 없어 외부 요청을 보내지 않았습니다.' }
  }
  let url: URL
  try {
    url = new URL(environment.TEAMS_WEBHOOK_URL!.trim())
    if (url.protocol !== 'https:' || url.username || url.password || url.hash ||
      !(/^[a-z0-9.-]+\.logic\.azure\.com$/.test(url.hostname) || /^[a-z0-9.-]+\.environment\.api\.powerplatform\.com$/.test(url.hostname))) throw new Error()
  } catch {
    return { status: 'failed' as const, reason: '서버의 Teams Workflows HTTPS URL 설정을 확인해 주세요.' }
  }
  try {
    const response = await (options.fetcher ?? fetch)(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(teamsPayload(parsed.data.message)),
      redirect: 'error', signal: AbortSignal.timeout(10000),
    })
    await response.body?.cancel()
    if (!response.ok) return { status: 'failed' as const, reason: `Teams 요청이 거절되었습니다(HTTP ${response.status}). 흐름 인증·실행 기록을 확인해 주세요.` }
    return { status: 'accepted' as const, reason: 'Teams가 요청을 접수했습니다. 실제 채널 게시는 Teams와 흐름 실행 기록에서 확인해 주세요.' }
  } catch {
    return { status: 'unknown' as const, reason: '네트워크 오류 또는 시간 초과로 접수 여부를 확인하지 못했습니다. 중복 전송을 피하려면 채널·흐름 기록을 확인한 뒤 다시 시도해 주세요.' }
  }
}
