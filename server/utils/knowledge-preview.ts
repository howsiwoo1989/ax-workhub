import snapshot from '../data/knowledge-preview.json'
import { knowledgeResultSchemas, type KnowledgeRequest, type KnowledgeApiResult, type KnowledgeSuccess } from '../../shared/knowledge-mcp'

// 유효한 입력의 모든 키와 값을 비교합니다. 생략값·옵션을 임의로 추정하지 않습니다.
function sameInput(a: Record<string, unknown>, b: Record<string, unknown>) {
  const keys = Object.keys(a).sort()
  return JSON.stringify(keys) === JSON.stringify(Object.keys(b).sort()) && keys.every(key => JSON.stringify(a[key]) === JSON.stringify(b[key]))
}
export function callKnowledgePreview(request: KnowledgeRequest): KnowledgeApiResult {
  const scenario = snapshot.cases.find(item => item.tool === request.tool && sameInput(item.arguments, request.arguments))
  if (!scenario) return { status: 'error', mode: 'snapshot-preview', code: 'UNSUPPORTED_SCENARIO', message: '정적 미리보기에서 지원하지 않는 시나리오입니다. 대표 예시 버튼으로 조회해 주세요.' }
  const result = knowledgeResultSchemas[request.tool].safeParse(scenario.result)
  if (!result.success || !result.data.ok) return { status: 'error', mode: 'snapshot-preview', code: 'INVALID_RESPONSE', message: '미리보기 데이터 형식을 확인하지 못했습니다.' }
  return { status: 'success', mode: 'snapshot-preview', tool: request.tool, input: request.arguments, result: result.data } as KnowledgeSuccess & { mode: 'snapshot-preview' }
}
