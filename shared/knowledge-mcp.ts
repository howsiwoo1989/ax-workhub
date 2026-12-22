import { z } from 'zod'

export const knowledgeToolNames = ['search_knowledge', 'analyze_impact', 'find_coverage_gaps', 'get_traceability'] as const
export type KnowledgeTool = typeof knowledgeToolNames[number]
export const knowledgeNodeTypes = ['Feature', 'Spec', 'Requirement', 'Issue', 'TestCase'] as const
const edgeTypes = ['DEFINES', 'IMPLEMENTS', 'VERIFIES', 'BLOCKS', 'IMPACTS'] as const
const id = z.string().min(1).max(100)
const ids = z.array(id).max(1000)
const text = z.string().max(4000)
const limit = z.number().int().min(1).max(50).optional()
const offset = z.number().int().min(0).max(1000).optional()
const maxDepth = z.number().int().min(1).max(6).optional()
const unique = <T>(values: T[]) => new Set(values).size === values.length
export const knowledgeInputSchemas = {
  search_knowledge: z.object({ query: z.string().trim().min(1).max(200), types: z.array(z.enum(knowledgeNodeTypes)).min(1).max(5).refine(unique).optional(), statuses: z.array(z.enum(['draft', 'active', 'resolved', 'retired'])).min(1).max(4).refine(unique).optional(), limit, offset }).strict(),
  analyze_impact: z.object({ nodeId: id, maxDepth }).strict(),
  find_coverage_gaps: z.object({ featureId: id.optional(), limit, offset, includeBlocked: z.boolean().optional() }).strict(),
  get_traceability: z.object({ nodeId: id, maxDepth, edgeTypes: z.array(z.enum(edgeTypes)).min(1).max(5).refine(unique).optional(), includeEvidence: z.boolean().optional() }).strict(),
}
export const knowledgeRequestSchema = z.discriminatedUnion('tool', [
  z.object({ tool: z.literal('search_knowledge'), arguments: knowledgeInputSchemas.search_knowledge }).strict(),
  z.object({ tool: z.literal('analyze_impact'), arguments: knowledgeInputSchemas.analyze_impact }).strict(),
  z.object({ tool: z.literal('find_coverage_gaps'), arguments: knowledgeInputSchemas.find_coverage_gaps }).strict(),
  z.object({ tool: z.literal('get_traceability'), arguments: knowledgeInputSchemas.get_traceability }).strict(),
])
export type KnowledgeRequest = z.infer<typeof knowledgeRequestSchema>
export const knowledgeNodeSchema = z.object({
  id, type: z.enum(knowledgeNodeTypes), title: text.min(1), description: text,
  status: z.enum(['draft', 'active', 'resolved', 'retired']), tags: z.array(text).max(100),
  source: z.object({ provider: z.enum(['mock', 'jira', 'confluence', 'database']), externalId: text.min(1) }).strict(),
}).strict()
export type KnowledgeNode = z.infer<typeof knowledgeNodeSchema>
const edge = z.object({ id, type: z.enum(edgeTypes), source: id, target: id, rationale: text.min(1) }).strict()
const path = z.object({ nodeIds: z.array(id).min(1).max(7), steps: z.array(z.object({ edgeId: id, direction: z.enum(['forward', 'reverse']) }).strict()).max(6) }).strict()
const reason = z.enum(['NO_ACTIVE_SPEC', 'NO_ACTIVE_TEST', 'NO_IMPLEMENTING_ISSUE'])
const count = z.number().int().nonnegative()
const next = count.nullable()
const meta = z.object({ schemaVersion: z.literal('1.0'), datasetVersion: text.min(1), truncated: z.boolean(), warnings: z.array(z.enum(['DEPTH_LIMIT', 'NODE_LIMIT', 'FEATURE_SCOPE_EXCLUDES_ORPHANS'])).max(3) }).strict()
const errorResult = z.object({ ok: z.literal(false), error: z.object({ code: z.enum(['INVALID_ARGUMENT', 'NOT_FOUND', 'DATA_UNAVAILABLE', 'INTERNAL_ERROR', 'RESPONSE_TOO_LARGE']), message: text }).strict() }).strict()
const graph = { rootId: id, nodes: z.array(knowledgeNodeSchema).max(100), edges: z.array(edge).max(5000) }
export const knowledgeDataSchemas = {
  search_knowledge: z.object({ items: z.array(z.object({ node: knowledgeNodeSchema, matchedFields: z.array(z.enum(['title', 'description', 'tags'])).min(1).max(3) }).strict()).max(50), total: count, nextOffset: next }).strict(),
  analyze_impact: z.object({ ...graph, impacts: z.array(z.object({ nodeId: id, distance: z.number().int().min(1).max(6), path }).strict()).max(99), activeBlockerEdgeIds: z.array(id).max(5000) }).strict(),
  find_coverage_gaps: z.object({
    scope: z.object({ featureId: id.nullable() }).strict(),
    summary: z.object({ requirements: count, withActiveSpec: count, withActiveTest: count, withImplementingIssue: count, missingSpec: count, missingTest: count, missingImplementation: count, requirementsWithGaps: count }).strict(),
    gaps: z.array(z.object({ requirement: knowledgeNodeSchema, reasons: z.array(reason).min(1).max(3), evidence: z.object({
      checkedRules: z.array(z.enum(['SPEC_DEFINES_REQUIREMENT', 'TEST_VERIFIES_REQUIREMENT', 'ISSUE_IMPLEMENTS_REQUIREMENT'])).length(3),
      linkedSpecIds: ids, activeSpecIds: ids, linkedTestCaseIds: ids, activeTestCaseIds: ids, linkedIssueIds: ids, implementingIssueIds: ids,
    }).strict() }).strict()).max(50), total: count, nextOffset: next,
    blocked: z.object({ items: z.array(z.object({ node: knowledgeNodeSchema, reason: z.literal('BLOCKED_BY_UNRESOLVED_ISSUE'), blockerIssues: z.array(knowledgeNodeSchema).max(1000), edges: z.array(edge).max(5000) }).strict()).max(50), total: count, nextOffset: next }).strict().optional(),
  }).strict(),
  get_traceability: z.object({ ...graph, paths: z.array(z.object({ targetId: id, path }).strict()).max(99), evidenceStatus: z.enum(['CONNECTED', 'NO_LINKS', 'PARTIAL']),
    evidence: z.object({ basis: z.literal('RETURNED_SUBGRAPH'), requirements: z.array(z.object({ requirementId: id, specIds: ids, issueIds: ids, testCaseIds: ids,
      verificationPoints: z.array(z.object({ sourceNodeId: id, field: z.literal('description'), text }).strict()).max(101), missingReasons: z.array(reason).max(3), omittedLinkedNodeIds: ids,
    }).strict()).max(100) }).strict().optional(),
  }).strict(),
}
export const knowledgeResultSchemas = {
  search_knowledge: z.union([z.object({ ok: z.literal(true), data: knowledgeDataSchemas.search_knowledge, meta }).strict(), errorResult]),
  analyze_impact: z.union([z.object({ ok: z.literal(true), data: knowledgeDataSchemas.analyze_impact, meta }).strict(), errorResult]),
  find_coverage_gaps: z.union([z.object({ ok: z.literal(true), data: knowledgeDataSchemas.find_coverage_gaps, meta }).strict(), errorResult]),
  get_traceability: z.union([z.object({ ok: z.literal(true), data: knowledgeDataSchemas.get_traceability, meta }).strict(), errorResult]),
}
export type KnowledgeResults = { [K in KnowledgeTool]: z.infer<typeof knowledgeResultSchemas[K]> }
export type KnowledgeSuccess = { [K in KnowledgeTool]: { status: 'success'; tool: K; input: KnowledgeRequest['arguments']; result: Extract<KnowledgeResults[K], { ok: true }> } }[KnowledgeTool]
export type KnowledgeMode = 'local-stdio' | 'snapshot-preview'
export type KnowledgeApiResult = (KnowledgeSuccess | { status: 'disabled'; message: string } | { status: 'error'; code: string; message: string }) & { mode?: KnowledgeMode }
export const knowledgeModeLabels = { 'local-stdio': '로컬 실서버 stdio 호출', 'snapshot-preview': '공개 데모: 동일 스냅샷 미리보기' } as const
export const knowledgeExamples = [
  { id: 'search-login', label: '검색 로그인', tool: 'search_knowledge', arguments: { query: '로그인', limit: 20, offset: 0 } },
  { id: 'impact-feature', label: '영향 FEAT-001', tool: 'analyze_impact', arguments: { nodeId: 'FEAT-001', maxDepth: 3 } },
  { id: 'impact-spec', label: '영향 SPEC-001', tool: 'analyze_impact', arguments: { nodeId: 'SPEC-001', maxDepth: 3 } },
  { id: 'coverage-all', label: '누락·차단 전체 조회 (빈칸)', tool: 'find_coverage_gaps', arguments: { includeBlocked: true, limit: 20, offset: 0 } },
  { id: 'trace-tc', label: '근거 추적 TC-001', tool: 'get_traceability', arguments: { nodeId: 'TC-001', maxDepth: 2, includeEvidence: true } },
] satisfies (KnowledgeRequest & { id: string; label: string })[]
export const knowledgeReasonLabels: Record<string, string> = {
  NO_ACTIVE_SPEC: '활성 기획서 연결 없음', NO_ACTIVE_TEST: '활성 TC 연결 없음', NO_IMPLEMENTING_ISSUE: '구현 Issue 연결 없음',
  BLOCKED_BY_UNRESOLVED_ISSUE: '미해결 Issue로 차단됨', DEPTH_LIMIT: '탐색 깊이 제한', NODE_LIMIT: '최대 노드 수 제한', FEATURE_SCOPE_EXCLUDES_ORPHANS: '고립 요구사항은 이 기능 범위에서 제외',
}
