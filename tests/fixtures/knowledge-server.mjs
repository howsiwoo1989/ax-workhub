// 합성 계약 시험 전용 서버. 자격증명·실제 데이터·외부 연결 없음.
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
const node = (id, type, title) => ({ id, type, title, description: '합성 검증 원문', status: 'active', tags: [], source: { provider: 'mock', externalId: id } })
const requirement = node('REQ-001', 'Requirement', '잠금 정책')
const spec = node('SPEC-001', 'Spec', '합성 기획서')
const edge = { id: 'EDGE-001', type: 'DEFINES', source: spec.id, target: requirement.id, rationale: '합성 기획 근거' }
const path = { nodeIds: [spec.id, requirement.id], steps: [{ edgeId: edge.id, direction: 'forward' }] }
const meta = { schemaVersion: '1.0', datasetVersion: 'contract-test', truncated: false, warnings: [] }
const server = new Server({ name: 'synthetic-contract', version: '1.0.0' }, { capabilities: { tools: {} } })
server.setRequestHandler(CallToolRequestSchema, async ({ params }) => {
  if (params.arguments?.nodeId === 'HANG') return new Promise(() => {})
  let result
  if (params.arguments?.nodeId === 'MISSING') result = { ok: false, error: { code: 'NOT_FOUND', message: 'private-path-or-secret' } }
  else {
    let data
    if (params.name === 'search_knowledge') data = { items: params.arguments.query === 'empty' ? [] : [{ node: { ...requirement, tags: process.env.KNOWLEDGE_MCP_ENTRY || process.env.TEAMS_WEBHOOK_URL ? ['environment-leak'] : [] }, matchedFields: ['title'] }], total: params.arguments.query === 'empty' ? 0 : 1, nextOffset: null }
    if (params.name === 'analyze_impact') data = { rootId: spec.id, nodes: [requirement, spec], edges: [edge], impacts: [{ nodeId: requirement.id, distance: 1, path }], activeBlockerEdgeIds: [] }
    if (params.name === 'find_coverage_gaps') data = { scope: { featureId: null }, summary: { requirements: 1, withActiveSpec: 1, withActiveTest: 0, withImplementingIssue: 0, missingSpec: 0, missingTest: 1, missingImplementation: 1, requirementsWithGaps: 1 }, gaps: [{ requirement, reasons: ['NO_ACTIVE_TEST', 'NO_IMPLEMENTING_ISSUE'], evidence: { checkedRules: ['SPEC_DEFINES_REQUIREMENT', 'TEST_VERIFIES_REQUIREMENT', 'ISSUE_IMPLEMENTS_REQUIREMENT'], linkedSpecIds: [spec.id], activeSpecIds: [spec.id], linkedTestCaseIds: [], activeTestCaseIds: [], linkedIssueIds: [], implementingIssueIds: [] } }], total: 1, nextOffset: null, ...(params.arguments.includeBlocked ? { blocked: { items: [], total: 0, nextOffset: null } } : {}) }
    if (params.name === 'get_traceability') data = { rootId: requirement.id, nodes: [requirement, spec], edges: [edge], paths: [{ targetId: spec.id, path: { nodeIds: [requirement.id, spec.id], steps: [{ edgeId: edge.id, direction: 'reverse' }] } }], evidenceStatus: 'CONNECTED', ...(params.arguments.includeEvidence ? { evidence: { basis: 'RETURNED_SUBGRAPH', requirements: [{ requirementId: requirement.id, specIds: [spec.id], issueIds: [], testCaseIds: [], verificationPoints: [{ sourceNodeId: requirement.id, field: 'description', text: requirement.description }], missingReasons: ['NO_ACTIVE_TEST', 'NO_IMPLEMENTING_ISSUE'], omittedLinkedNodeIds: [] }] } } : {}) }
    result = { ok: true, data, meta }
  }
  return { content: [{ type: 'text', text: JSON.stringify(result) }], structuredContent: result, isError: !result.ok }
})
await server.connect(new StdioServerTransport())
