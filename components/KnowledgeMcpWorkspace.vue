<script setup lang="ts">
import { knowledgeExamples, knowledgeModeLabels, knowledgeInputSchemas, knowledgeNodeTypes, knowledgeReasonLabels, type KnowledgeMode, type KnowledgeApiResult, type KnowledgeNode, type KnowledgeRequest, type KnowledgeTool } from '~/shared/knowledge-mcp'

useHead({ title: '지식 MCP 체험 · AX WorkHub' })
const { data: modeInfo } = await useFetch<{ mode: KnowledgeMode }>('/api/knowledge-mcp-mode')
const mode = computed(() => response.value?.mode ?? modeInfo.value?.mode)
const experiences = [
  { tool: 'search_knowledge', label: '검색', icon: 'i-lucide-search', help: '키워드로 합성 기획·요구사항·이슈·TC를 찾습니다.' },
  { tool: 'analyze_impact', label: '영향 범위 분석', icon: 'i-lucide-git-branch', help: '선택 항목의 변경이 연결된 항목으로 퍼지는 경로를 확인합니다.' },
  { tool: 'find_coverage_gaps', label: '누락·차단 탐지', icon: 'i-lucide-shield-alert', help: '요구사항의 빠진 연결과 미해결 Issue의 차단 대상을 확인합니다.' },
  { tool: 'get_traceability', label: '근거 추적', icon: 'i-lucide-route', help: 'TC와 요구사항·기획서의 연결 및 원문 검증 포인트를 확인합니다.' },
] as const
const selected = ref<KnowledgeTool>('search_knowledge')
const query = ref('로그인')
const nodeType = ref('')
const impactId = ref('SPEC-001')
const traceId = ref('TC-001')
const depth = ref(3)
const featureId = ref('')
const includeBlocked = ref(true)
const includeEvidence = ref(true)
const pending = ref(false)
const error = ref('')
const response = shallowRef<KnowledgeApiResult | null>(null)
const submitted = shallowRef<KnowledgeRequest | null>(null)
const offset = ref(0)
let active: AbortController | undefined
let disposed = false
onBeforeUnmount(() => { disposed = true; active?.abort() })
const experience = computed(() => experiences.find(item => item.tool === selected.value)!)
const success = computed(() => response.value?.status === 'success' ? response.value : null)
const search = computed(() => success.value?.tool === 'search_knowledge' ? success.value.result.data : null)
const impact = computed(() => success.value?.tool === 'analyze_impact' ? success.value.result.data : null)
const coverage = computed(() => success.value?.tool === 'find_coverage_gaps' ? success.value.result.data : null)
const trace = computed(() => success.value?.tool === 'get_traceability' ? success.value.result.data : null)
const nodes = computed<KnowledgeNode[]>(() => search.value?.items.map(item => item.node) ?? impact.value?.nodes ?? trace.value?.nodes ?? [])
const paths = computed(() => impact.value?.impacts.map(item => ({ targetId: item.nodeId, distance: item.distance, path: item.path })) ?? trace.value?.paths.map(item => ({ ...item, distance: item.path.steps.length })) ?? [])
const edges = computed(() => impact.value?.edges ?? trace.value?.edges ?? [])
const pagination = computed(() => search.value ?? coverage.value)
const hasMore = computed(() => pagination.value?.nextOffset != null || coverage.value?.blocked?.nextOffset != null)
const reasonLabel = (reason: string) => knowledgeReasonLabels[reason] ?? reason
const nodeLabel = (id: string) => nodes.value.find(node => node.id === id)?.title ?? id
const edgeLabel = (id: string) => edges.value.find(edge => edge.id === id)?.type ?? id
function reset() { response.value = null; submitted.value = null; offset.value = 0; error.value = '' }
function select(tool: KnowledgeTool) { if (pending.value) return; selected.value = tool; reset() }
async function runExample(id: string) {
  if (pending.value) return
  const example = knowledgeExamples.find(item => item.id === id)!
  selected.value = example.tool
  query.value = '로그인'; nodeType.value = ''; featureId.value = ''
  impactId.value = example.id === 'impact-feature' ? 'FEAT-001' : 'SPEC-001'
  traceId.value = 'TC-001'; depth.value = example.tool === 'get_traceability' ? 2 : 3
  includeBlocked.value = true; includeEvidence.value = true
  reset()
  await nextTick()
  await execute()
}
watch([query, nodeType, impactId, traceId, depth, featureId, includeBlocked, includeEvidence], reset)
function request(pageOffset: number): KnowledgeRequest {
  if (selected.value === 'search_knowledge') return { tool: selected.value, arguments: knowledgeInputSchemas.search_knowledge.parse({ query: query.value, ...(nodeType.value ? { types: [nodeType.value] } : {}), limit: 20, offset: pageOffset }) }
  if (selected.value === 'analyze_impact') return { tool: selected.value, arguments: knowledgeInputSchemas.analyze_impact.parse({ nodeId: impactId.value.trim(), maxDepth: depth.value }) }
  if (selected.value === 'find_coverage_gaps') return { tool: selected.value, arguments: knowledgeInputSchemas.find_coverage_gaps.parse({ ...(featureId.value.trim() ? { featureId: featureId.value.trim() } : {}), includeBlocked: includeBlocked.value, limit: 20, offset: pageOffset }) }
  return { tool: selected.value, arguments: knowledgeInputSchemas.get_traceability.parse({ nodeId: traceId.value.trim(), maxDepth: depth.value, includeEvidence: includeEvidence.value }) }
}
async function execute(pageOffset = 0) {
  if (pending.value) return
  let input: KnowledgeRequest
  try { input = request(pageOffset) } catch { error.value = '키워드·ID와 1~6 사이의 탐색 깊이를 확인해 주세요.'; return }
  pending.value = true; error.value = ''; response.value = null; submitted.value = input
  active = new AbortController()
  try {
    const value = await $fetch<KnowledgeApiResult>('/api/knowledge-mcp', { method: 'POST', body: input, retry: 0, timeout: 16000, signal: active.signal })
    if (!disposed) { response.value = value; offset.value = pageOffset }
  } catch { if (!disposed) error.value = '요청을 완료하지 못했습니다. 연결 상태와 요청 출처를 확인한 뒤 다시 시도해 주세요.' }
  finally { pending.value = false; active = undefined }
}
</script>

<template>
  <div class="page-content knowledge-page">
    <div class="page-heading"><div><p class="eyebrow">Knowledge MCP</p><h1>지식 MCP 체험</h1><p class="page-description">합성 지식의 연결을 눌러 보며 검색·영향·누락·근거를 확인하세요.</p></div><UBadge color="neutral" variant="subtle">{{ mode ? knowledgeModeLabels[mode] : '실행 모드 확인 필요' }}</UBadge></div>
    <p class="source-note">기획서(Spec) → 요구사항(Requirement) ↔ 구현 작업(Issue) · 검증 TC의 관계를 조회합니다. 외부 LLM 호출·수정·삭제는 없습니다.</p>
    <p v-if="mode === 'snapshot-preview'" class="source-note">읽기 전용 · synthetic-v2.0 · 36노드·48관계의 동일 합성 스냅샷입니다. 사전 생성된 응답만 표시하며 프로세스 실행·외부 호출은 없습니다. 임의 입력·옵션 변경은 지원하지 않습니다.</p>
    <div class="knowledge-examples" role="group" aria-label="대표 예시 바로 실행"><UButton v-for="example in knowledgeExamples" :key="example.id" color="neutral" variant="outline" :disabled="pending" @click="runExample(example.id)">{{ example.label }}</UButton></div>
    <div class="knowledge-experiences" role="group" aria-label="MCP 체험 선택">
      <button v-for="item in experiences" :key="item.tool" type="button" :aria-pressed="selected === item.tool" :disabled="pending" @click="select(item.tool)"><UIcon :name="item.icon" /><strong>{{ item.label }}</strong><small>{{ item.tool }}</small></button>
    </div>
    <section class="data-panel knowledge-form" aria-label="MCP 조회 조건">
      <h2>{{ experience.label }}</h2><p class="source-note">{{ experience.help }}</p>
      <form @submit.prevent="execute(0)">
        <fieldset :disabled="pending">
          <div v-if="selected === 'search_knowledge'" class="knowledge-fields">
            <label for="knowledge-query">검색어<input id="knowledge-query" v-model="query" maxlength="200" required placeholder="예: 로그인"></label>
            <label for="knowledge-type">노드 종류<select id="knowledge-type" v-model="nodeType"><option value="">전체 종류</option><option v-for="type in knowledgeNodeTypes" :key="type" :value="type">{{ type }}</option></select></label>
          </div>
          <div v-else-if="selected === 'find_coverage_gaps'" class="knowledge-fields">
            <label for="knowledge-feature">기능 ID (선택)<input id="knowledge-feature" v-model="featureId" maxlength="100" placeholder="전체 또는 FEAT-002"></label>
            <label class="knowledge-toggle" for="knowledge-blocked"><input id="knowledge-blocked" v-model="includeBlocked" type="checkbox">차단 항목도 확인</label>
          </div>
          <div v-else class="knowledge-fields">
            <label v-if="selected === 'analyze_impact'" for="knowledge-impact-id">시작 항목 ID<input id="knowledge-impact-id" v-model="impactId" maxlength="100" required placeholder="예: SPEC-001"></label>
            <label v-else for="knowledge-trace-id">근거를 찾을 항목 ID<input id="knowledge-trace-id" v-model="traceId" maxlength="100" required placeholder="예: TC-001"></label>
            <label for="knowledge-depth">탐색 깊이 (1~6)<input id="knowledge-depth" v-model.number="depth" type="number" min="1" max="6" step="1" required></label>
            <label v-if="selected === 'get_traceability'" class="knowledge-toggle" for="knowledge-evidence"><input id="knowledge-evidence" v-model="includeEvidence" type="checkbox">TC 작성용 원문 근거 포함</label>
          </div>
          <UButton type="submit" :loading="pending" :disabled="pending" icon="i-lucide-play">{{ pending ? '조회 중' : '조회 실행' }}</UButton>
        </fieldset>
      </form>
    </section>
    <p v-if="pending" role="status" class="workspace-message">{{ mode === 'local-stdio' ? '로컬 MCP 서버에서 조회 중입니다.' : '스냅샷 미리보기를 불러오는 중입니다.' }}</p>
    <p v-else-if="error" role="alert" class="workspace-message knowledge-error">{{ error }}</p>
    <div v-else-if="response?.status === 'disabled'" role="status" class="workspace-message"><h2>{{ response.message }}</h2><p>서버 설정과 실행 모드를 확인한 뒤 다시 시도해 주세요.</p></div>
    <div v-else-if="response?.status === 'error'" role="alert" class="workspace-message knowledge-error"><h2>조회하지 못했습니다</h2><p>{{ response.message }}</p><small>{{ response.code }}</small></div>
    <p v-else-if="!success" class="workspace-message">체험을 고르고 조회 실행을 눌러 주세요. 결과는 이 화면에서만 확인하며 저장하지 않습니다.</p>

    <template v-if="success">
      <div class="knowledge-status" role="status"><strong>{{ trace?.evidenceStatus === 'PARTIAL' || success.result.meta.truncated ? 'PARTIAL · 일부 범위 결과' : trace?.evidenceStatus === 'NO_LINKS' ? '연결 근거 없음' : '조회 완료' }}</strong><span>데이터 버전 {{ success.result.meta.datasetVersion }}</span></div>
      <p v-for="warning in success.result.meta.warnings" :key="warning" class="knowledge-warning">{{ reasonLabel(warning) }} ({{ warning }})</p>
      <p v-if="success.result.meta.truncated" class="source-note">탐색 제한으로 전체 관계를 확인하지 못했습니다. 연결 없음과 구분해 해석하고 필요하면 깊이를 조정하세요.</p>

      <section v-if="search" class="data-panel" aria-label="검색 결과"><h2>검색 결과 · {{ search.total }}개</h2><p v-if="!search.items.length" class="source-note">조건에 맞는 결과가 없습니다.</p><p v-else class="source-note">현재 {{ offset + 1 }}~{{ offset + search.items.length }}번째 항목입니다.</p></section>
      <section v-if="nodes.length" class="data-panel knowledge-section" aria-label="노드 목록">
        <h2>조회된 노드 · {{ nodes.length }}개</h2>
        <div class="knowledge-node-grid"><article v-for="node in nodes" :key="node.id" class="knowledge-node"><small>{{ node.type }} · {{ node.id }}</small><h3>{{ node.title }}</h3><p>{{ node.description }}</p><span class="knowledge-chip">{{ node.status }}</span><span v-if="impact?.activeBlockerEdgeIds.some(id => edges.some(edge => edge.id === id && edge.target === node.id))" class="knowledge-chip knowledge-danger">차단됨</span></article></div>
      </section>
      <section v-if="paths.length" class="data-panel knowledge-section" aria-label="근거 경로">
        <h2>{{ impact ? '영향 경로' : '근거 체인' }} · {{ paths.length }}개</h2>
        <article v-for="item in paths" :key="item.targetId" class="knowledge-path"><h3>{{ item.targetId }} · {{ nodeLabel(item.targetId) }} <small>{{ item.distance }}단계</small></h3><ol><li v-for="(id, index) in item.path.nodeIds" :key="index"><span v-if="index > 0" class="knowledge-path-edge">{{ item.path.steps[index - 1]?.direction === 'reverse' ? '←' : '→' }} {{ edgeLabel(item.path.steps[index - 1]!.edgeId) }}</span><strong>{{ id }}</strong><small>{{ nodeLabel(id) }}</small></li></ol></article>
      </section>
      <p v-if="(impact || trace) && !paths.length" class="workspace-message">시작 항목에 연결된 조회 경로가 없습니다.</p>

      <template v-if="coverage">
        <div class="knowledge-summary" aria-label="누락 요약"><div><span>대상 요구사항</span><strong>{{ coverage.summary.requirements }}</strong></div><div><span>누락 요구사항 (중복 제외)</span><strong>{{ coverage.summary.requirementsWithGaps }}</strong></div><div><span>기획서 / 구현 / 활성 TC 누락</span><strong>{{ coverage.summary.missingSpec }} / {{ coverage.summary.missingImplementation }} / {{ coverage.summary.missingTest }}</strong></div></div>
        <section class="data-panel knowledge-section" aria-label="누락 요구사항"><h2>연결 누락 · {{ coverage.total }}개</h2><p class="source-note">작성된 요구사항의 연결 누락입니다. 아직 작성되지 않은 요구사항이나 테스트 실행 성공 여부는 판단하지 않습니다.</p><p v-if="!coverage.gaps.length">이 페이지에 누락 항목이 없습니다.</p><article v-for="gap in coverage.gaps" :key="gap.requirement.id" class="knowledge-node"><small>{{ gap.requirement.id }}</small><h3>{{ gap.requirement.title }}</h3><ul><li v-for="reason in gap.reasons" :key="reason">{{ reasonLabel(reason) }} <small>{{ reason }}</small></li></ul><p>기획서 {{ gap.evidence.activeSpecIds.join(', ') || '없음' }} · 구현 {{ gap.evidence.implementingIssueIds.join(', ') || '없음' }} · 활성 TC {{ gap.evidence.activeTestCaseIds.join(', ') || '없음' }}</p></article></section>
        <section v-if="coverage.blocked" class="data-panel knowledge-section" aria-label="차단 항목"><h2>차단 항목 · {{ coverage.blocked.total }}개</h2><p v-if="!coverage.blocked.items.length">이 페이지에 활성 차단 항목이 없습니다.</p><article v-for="item in coverage.blocked.items" :key="item.node.id" class="knowledge-node"><h3>{{ item.node.id }} · {{ item.node.title }}</h3><span class="knowledge-chip knowledge-danger">차단됨</span><p>{{ reasonLabel(item.reason) }}</p><ul><li v-for="edge in item.edges" :key="edge.id">{{ edge.source }} → {{ edge.target }} · {{ edge.rationale }} <small>({{ edge.id }})</small></li></ul></article></section>
        <p v-else class="source-note">차단 항목을 요청하지 않았습니다. 차단 여부는 미조회 상태입니다.</p>
      </template>
      <section v-if="trace?.evidence" class="data-panel knowledge-section" aria-label="TC 원문 근거"><h2>TC 작성용 원문 검증 포인트</h2><p class="source-note">조회된 하위 그래프의 원문 인용입니다. 새 TC 초안이나 예상 결과를 자동 생성하지 않습니다.</p><p v-if="!trace.evidence.requirements.length">반환 범위에 요구사항 근거가 없습니다.</p><article v-for="item in trace.evidence.requirements" :key="item.requirementId" class="knowledge-node"><h3>{{ item.requirementId }} · {{ nodeLabel(item.requirementId) }}</h3><p>기획서 {{ item.specIds.join(', ') || '반환 범위에 없음' }} · 구현 {{ item.issueIds.join(', ') || '반환 범위에 없음' }} · TC {{ item.testCaseIds.join(', ') || '반환 범위에 없음' }}</p><blockquote v-for="(point, index) in item.verificationPoints" :key="index"><p>{{ point.text }}</p><cite>{{ point.sourceNodeId }} · {{ point.field }}</cite></blockquote><p v-if="item.missingReasons.length" class="knowledge-warning">실제 연결 누락: {{ item.missingReasons.map(reasonLabel).join(' · ') }}</p><p v-if="item.omittedLinkedNodeIds.length" class="source-note">연결은 있으나 이번 범위에서 생략됨: {{ item.omittedLinkedNodeIds.join(', ') }}</p></article></section>
      <p v-else-if="trace" class="source-note">TC 원문 근거 옵션을 요청하지 않았습니다. 위 근거 체인만 조회했습니다.</p>
      <div v-if="pagination" class="knowledge-pagination"><UButton color="neutral" variant="outline" :disabled="pending || offset === 0" @click="execute(Math.max(0, offset - 20))">이전 페이지</UButton><span>{{ Math.floor(offset / 20) + 1 }}페이지</span><UButton color="neutral" variant="outline" :disabled="pending || !hasMore" @click="execute(offset + 20)">다음 페이지</UButton></div>
    </template>
    <details v-if="submitted" class="data-panel knowledge-json"><summary>Tool 입력·응답 JSON 보기</summary><h3>Tool 입력</h3><pre>{{ JSON.stringify(submitted, null, 2) }}</pre><h3>API 응답 · result는 검증된 Tool 응답</h3><pre>{{ response ? JSON.stringify(response, null, 2) : '응답 대기 중' }}</pre></details>
  </div>
</template>

<style scoped>
.knowledge-page { max-width: 1400px; }
.knowledge-examples { display:flex; flex-wrap:wrap; gap:10px; margin:18px 0; }
.knowledge-experiences { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:12px; margin:22px 0; }
.knowledge-experiences button { display:grid; gap:7px; padding:16px; text-align:left; border:1px solid var(--workspace-border); border-radius:8px; background:var(--workspace-surface); min-width:0; cursor:pointer; }
.knowledge-experiences button[aria-pressed="true"] { border-color:var(--workspace-primary); background:var(--workspace-active-bg); }
.knowledge-experiences button:disabled { cursor:wait; opacity:.7; }
.knowledge-experiences small { overflow-wrap:anywhere; color:var(--workspace-muted); font-size:11px; }
.knowledge-page :is(button,input,select,summary):focus-visible { outline:2px solid var(--workspace-primary); outline-offset:3px; }
.knowledge-fields { display:flex; flex-wrap:wrap; gap:16px; margin-bottom:18px; }
.knowledge-fields label { display:grid; gap:8px; font-size:13px; flex:1 1 200px; min-width:0; }
.knowledge-fields :is(input:not([type="checkbox"]),select) { width:100%; min-width:0; padding:10px; border:1px solid var(--workspace-border); border-radius:6px; background:var(--workspace-surface); min-height:44px; }
.knowledge-fields .knowledge-toggle { display:flex; align-items:center; gap:8px; }
.knowledge-toggle input { width:18px; height:18px; }
.knowledge-section,.knowledge-json { margin-top:18px; }
.knowledge-status { display:flex; flex-wrap:wrap; justify-content:space-between; gap:10px; padding:18px 0 6px; font-size:13px; }
.knowledge-status span,.knowledge-node small { color:var(--workspace-muted); font-size:12px; }
.knowledge-warning { color:var(--workspace-warning); padding:10px 0; font-size:13px; overflow-wrap:anywhere; }
.knowledge-error { color:var(--workspace-danger); }
.knowledge-node-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12px; margin-top:14px; }
.knowledge-node { padding:16px; border:1px solid var(--workspace-border-subtle); border-radius:8px; margin-top:12px; overflow-wrap:anywhere; min-width:0; }
.knowledge-node h3,.knowledge-path h3 { font-weight:650; font-size:14px; margin:6px 0 10px; }
.knowledge-node p,.knowledge-node li { font-size:13px; line-height:1.8; }
.knowledge-node ul { list-style:disc; padding-left:20px; }
.knowledge-chip { display:inline-block; margin:8px 8px 0 0; padding:3px 8px; background:var(--workspace-hover); border-radius:5px; font-size:12px; }
.knowledge-danger { color:var(--workspace-danger); }
.knowledge-path { border-bottom:1px solid var(--workspace-border-subtle); padding:16px 0; overflow-wrap:anywhere; }
.knowledge-path ol { display:flex; flex-wrap:wrap; gap:12px; }
.knowledge-path li { display:grid; gap:6px; min-width:0; font-size:12px; }
.knowledge-path li small { max-width:220px; color:var(--workspace-muted); }
.knowledge-path-edge { color:var(--workspace-primary); }
.knowledge-summary { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:12px; margin-top:18px; }
.knowledge-summary div { padding:16px; background:var(--workspace-surface); border:1px solid var(--workspace-border); border-radius:8px; }
.knowledge-summary span { display:block; font-size:12px; color:var(--workspace-muted); }
.knowledge-summary strong { display:block; font-size:22px; margin-top:8px; }
.knowledge-node blockquote { margin:12px 0; padding:10px 14px; border-left:3px solid var(--workspace-primary); background:var(--workspace-page); }
.knowledge-node cite { font-size:11px; color:var(--workspace-muted); }
.knowledge-pagination { display:flex; justify-content:center; align-items:center; gap:14px; margin-top:18px; font-size:13px; }
.knowledge-json summary { cursor:pointer; font-weight:650; min-height:32px; }
.knowledge-json h3 { font-size:13px; margin-top:14px; }
.knowledge-json pre { max-height:480px; overflow:auto; white-space:pre-wrap; overflow-wrap:anywhere; font-size:12px; padding:14px; margin-top:10px; background:var(--workspace-page); border-radius:6px; }
@media(max-width:800px) { .knowledge-experiences { grid-template-columns:repeat(2,minmax(0,1fr)); }.knowledge-node-grid,.knowledge-summary { grid-template-columns:1fr; } }
</style>
