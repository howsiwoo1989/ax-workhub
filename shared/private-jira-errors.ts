export const privateJiraMessages = {
  JIRA_CONFIG_REQUIRED: '로컬 서버의 AX_JIRA_SITE·AX_JIRA_PROJECT 설정을 확인해 주세요. 실제 값은 Git 제외된 .env.local에만 보관합니다.',
  SESSION_REQUIRED: '로컬 연결을 찾을 수 없거나 인증이 만료됐습니다. 서버 재시작·연결 해제 여부를 확인하고 Atlassian 계정으로 다시 연결해 주세요.',
  JIRA_RESPONSE_INVALID: 'Jira 응답 형식을 확인하지 못했습니다. 연결을 해제한 뒤 다시 연결해 주세요.',
  JIRA_QUERY_FAILED: 'Jira 조회를 완료하지 못했습니다. LOCAL 사이트 접근 동의와 계정 권한을 확인해 주세요.',
  JIRA_INCOMPLETE: '전체 페이지를 가져오지 못했습니다. 기존 결과는 유지되며 새 보고서는 생성하지 않습니다.',
  MCP_CONNECT_FAILED: 'MCP 인증을 시작하지 못했습니다. 로컬 callback과 허용 도메인 설정을 확인해 주세요.',
  REQUEST_BUSY: '진행 중인 요청이 있습니다. 잠시 기다리거나 연결을 해제해 주세요.',
} as const

export type PrivateJiraErrorCode = keyof typeof privateJiraMessages
export class PrivateJiraError extends Error {
  constructor(public code: PrivateJiraErrorCode) { super(code) }
}
export function privateJiraErrorMessage(input: unknown) {
  const error = input as { data?: { data?: { code?: string }; code?: string }; statusCode?: number; status?: number }
  const code = error?.data?.data?.code ?? error?.data?.code
  if (code && Object.hasOwn(privateJiraMessages, code)) return privateJiraMessages[code as PrivateJiraErrorCode]
  if (error?.statusCode === 401 || error?.status === 401) return privateJiraMessages.SESSION_REQUIRED
  return '요청을 완료하지 못했습니다. 기존 결과는 갱신되지 않았습니다. 연결을 확인하고 다시 시도해 주세요.'
}
