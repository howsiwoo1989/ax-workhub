<script setup lang="ts">
import { teamsResultSchema } from '~/shared/teams'
import { assistantPeriod, assistantTemplates, assistantRequestSchema, createAssistantDraft, type AssistantRequest } from '~/shared/assistant'
import { issuesResponseSchema, projectsResponseSchema, statusLabels, type Issue } from '~/shared/issues'
import { resolveDefaultProject } from '~/shared/preferences'
useHead({ title: 'AI 어시스턴트 · AX WorkHub' })
const preferences = usePreferences()
const { isPrivate, source } = await useWorkspaceMode()
const projects = await useFetch('/api/projects', { transform: value => projectsResponseSchema.parse(value) })
const request = reactive<AssistantRequest>({ scope: 'weekly', groupBy: 'assignee', template: 'check', project: '', tone: 'channel', memo: '' })
watch(() => preferences.excludedAssigneeIds, ids => {
  if (ids.length || request.excludedAssigneeIds) request.excludedAssigneeIds = [...ids]
}, { immediate: true, deep: true, flush: 'sync' })
let defaultsApplied = false
const defaultsSnapshot = () => JSON.stringify({ ...request, excludedAssigneeIds: undefined })
const initialRequest = defaultsSnapshot()
function applyDefaults() {
  request.project = resolveDefaultProject(preferences.values, source.value, preferences.localProject, projects.data.value?.projects ?? [])
  request.tone = preferences.values.assistantTone
  defaultsApplied = true
}
watch(() => [preferences.loaded, projects.status.value, source.value], () => {
  if (!defaultsApplied && preferences.loaded && source.value && projects.status.value === 'success') {
    if (defaultsSnapshot() === initialRequest) applyDefaults()
    else defaultsApplied = true
  }
}, { immediate: true, flush: 'post' })
const period = ref(assistantPeriod())
const appliedRange = ref('')
const appliedGrouping = ref('')
const rangeLabel = computed(() => request.scope === 'all' ? '전체 기간' : `${period.value.startDate} ~ ${period.value.endDate} (한국 시간, 마지막 수정일 기준·양 끝 포함)`)
const sending = ref(false)
const sendResult = ref('')
const busy = ref(false)
const progress = ref('')
const error = ref('')
const message = ref('')
const draft = ref('')
const evidence = ref<Issue[]>([])
const excludedIssues = ref<Issue[]>([])
const generated = ref(false)
const approved = ref(false)
const snapshot = ref('')
const dataAsOf = ref('')
const editor = ref<HTMLTextAreaElement>()
const changed = computed(() => generated.value && snapshot.value !== JSON.stringify(request))
watch(request, () => { approved.value = false; message.value = '' })
watch(draft, () => { approved.value = false; message.value = '' })
const pause = () => new Promise(resolve => setTimeout(resolve, 300))
async function send() {
  if (busy.value || sending.value || changed.value || !approved.value || request.tone !== 'channel' || !draft.value.trim()) return
  if (!window.confirm('현재 초안을 설정된 Teams 채널로 전송할까요? 로컬 설정이 없거나 공개 데모이면 Mock 처리합니다. 대상 채널과 내용을 확인해 주세요.')) return
  sending.value = true; sendResult.value = ''
  try {
    const result = teamsResultSchema.parse(await $fetch<unknown>('/api/teams/send', {
      method: 'POST', body: { message: draft.value, confirmed: true, destination: 'channel' }, retry: 0,
    }))
    sendResult.value = ({ mock: 'Mock 완료', accepted: '요청 접수', failed: '전송 실패', unknown: '접수 여부 미확인' })[result.status] + ': ' + result.reason
  } catch {
    sendResult.value = '결과를 확인하지 못했습니다. 로컬 요청 출처와 메시지 길이를 확인하고 채널·흐름 기록에서 중복 여부를 확인해 주세요.'
  } finally { sending.value = false }
}
async function generate() {
  if (busy.value || sending.value) return
  if (draft.value && !window.confirm('다시 생성하면 수정한 초안이 새 초안으로 바뀝니다. 계속할까요?')) return
  const parsed = assistantRequestSchema.safeParse(request)
  if (!parsed.success) { error.value = '조건과 메모 길이(최대 200자)를 확인해 주세요.'; return }
  busy.value = true; error.value = ''; message.value = ''; approved.value = false
  try {
    progress.value = '이슈 데이터를 확인하고 있어요'
    const response = issuesResponseSchema.parse(await $fetch<unknown>('/api/issues', { retry: 0 }))
    await pause()
    progress.value = '초안을 정리하고 있어요'
    await pause()
    const now = new Date()
    period.value = assistantPeriod(now)
    const result = createAssistantDraft(response.issues, parsed.data, now)
    appliedRange.value = rangeLabel.value
    appliedGrouping.value = parsed.data.template === 'followup' ? (parsed.data.groupBy === 'assignee' ? '담당자별' : '[카테고리]별') : ''
    evidence.value = result.evidence; excludedIssues.value = result.excludedIssues; draft.value = result.draft
    dataAsOf.value = response.dataAsOf; snapshot.value = JSON.stringify(request); generated.value = true
    if (draft.value) { await nextTick(); editor.value?.focus() }
  } catch { error.value = '이슈 데이터를 확인하지 못했어요. 다시 시도해 주세요. 기존 초안과 근거는 유지됩니다.' }
  finally { busy.value = false; progress.value = '' }
}
async function copy() {
  try {
    await navigator.clipboard.writeText(draft.value)
    message.value = '초안을 복사했어요.'
  } catch {
    message.value = '복사하지 못했어요. 초안이 선택되면 직접 복사해 주세요.'
    editor.value?.focus(); editor.value?.select()
  }
}
</script>
<template>
  <div class="page-content assistant-page">
    <div class="page-heading"><div><p class="eyebrow">AI Assistant</p><h1>AI 어시스턴트</h1><p class="page-description">업무를 고르고 조건만 선택하세요. 근거를 확인한 뒤 초안을 다듬을 수 있어요.</p></div><UBadge color="neutral" variant="subtle">규칙 기반 · {{ isPrivate ? '로컬 Jira' : 'Mock' }}</UBadge></div>
    <p class="report-policy">{{ isPrivate ? '전체 조회한 실제 Jira 이슈로 규칙 기반 초안을 만듭니다. 데이터와 입력은 메모리에서만 처리합니다. 인증정보는 입력하지 마세요.' : '합성 Mock 이슈로 초안을 만드는 시뮬레이션입니다. 실제 회사 정보나 인증정보는 입력하지 마세요.' }} 실제 LLM API 호출은 없어요. Teams 채널 전송은 로컬 설정과 별도 확인이 있을 때만 실행하며 공개 데모는 Mock 처리합니다. 담당자·상태를 추측하지 않으며, 입력과 확정 결과는 저장되지 않습니다.</p>
    <form class="data-panel" :aria-busy="busy" @submit.prevent="generate">
      <p class="source-note">담당자 집계 제외 설정: {{ preferences.excludedAssigneeIds.length }}명 · <NuxtLink to="/settings">설정에서 변경·해제</NuxtLink>. 제외 조건은 새 초안과 근거에 적용하며 기존 편집은 다시 생성하기 전까지 유지합니다.</p>
      <UButton type="button" color="neutral" variant="outline" :disabled="busy || sending || !preferences.loaded || !source || projects.status.value !== 'success'" @click="applyDefaults">저장한 기본 설정 적용</UButton>
      <fieldset :disabled="busy || sending"><legend>1. 어떤 업무를 도와드릴까요?</legend><div class="assistant-templates"><label v-for="item in assistantTemplates" :key="item.key" class="assistant-card" :class="{ selected: request.template === item.key }"><input v-model="request.template" type="radio" name="assistant-template" :value="item.key"><strong>{{ item.title }}</strong><span>{{ item.description }}</span></label></div></fieldset>
      <fieldset :disabled="busy || sending" class="assistant-conditions"><legend>2. 조건을 선택해 주세요</legend>
        <label v-if="request.template === 'followup'">팔로업 분류<select v-model="request.groupBy"><option value="assignee">담당자별</option><option value="category">[카테고리]별</option></select><span>카테고리는 이슈 제목 앞의 [태그]입니다. 태그가 없으면 카테고리 없음으로 표시합니다.</span></label>
        <label>대상 기간<select v-model="request.scope"><option value="weekly">전주·금주 업무 기한</option><option value="all">전체 기간</option></select></label>
        <label>대상 프로젝트<select v-model="request.project"><option value="">전체</option><option v-for="project in projects.data.value?.projects ?? []" :key="project.key" :value="project.key">{{ project.key }} · {{ project.name }}</option></select></label>
        <label>톤 / 수신자<select v-model="request.tone"><option value="channel">팀 채널 공지용</option><option value="direct">담당자 1:1 리마인드용</option></select></label>
        <label>한 줄 메모 (선택, 최대 200자)<input v-model="request.memo" maxlength="200" placeholder="예: 다음 회의 전에 확인 부탁드려요"></label>
      </fieldset>
      <p>선택 범위: {{ rangeLabel }}. 주간 보고서와 같은 기본 날짜 범위를 사용하며 이 화면은 기한(dueDate)이 아닌 마지막 수정일(updatedAt)로 분류합니다.</p>
      <p>1:1 초안도 수신자를 자동 지정하지 않아요. 미지정 이슈는 보낼 대상을 직접 확인해 주세요.</p>
      <p v-if="projects.status.value === 'pending'" role="status">프로젝트를 확인하고 있어요.</p>
      <div v-if="projects.error.value" role="alert">프로젝트를 불러오지 못했어요. <UButton type="button" color="neutral" variant="outline" @click="projects.refresh()">프로젝트 다시 불러오기</UButton></div>
      <UButton type="submit" :loading="busy" :disabled="busy || sending">{{ generated ? '다시 생성' : '초안 만들기' }}</UButton>
      <p role="status" aria-live="polite">{{ progress }}</p><p v-if="error" role="alert">{{ error }}</p>
    </form>
    <p v-if="generated">초안·근거 적용 범위: {{ appliedRange }}<span v-if="appliedGrouping"> · 초안 분류: {{ appliedGrouping }}</span></p>
    <p v-if="changed" role="status">조건이 바뀌었어요. 아래 결과는 이전 조건의 초안입니다. 다시 생성해 주세요.</p>
    <AssigneeExclusionNotice v-if="generated" :issues="excludedIssues" scope="생성 당시 기간·프로젝트 (업무 템플릿 적용 전)" />
    <section v-if="generated && !evidence.length" class="data-panel" aria-label="대상 이슈 없음"><h2>해당하는 이슈가 없어요</h2><p>선택한 기간·프로젝트·업무 조건에 해당하는 이슈가 없어 초안을 만들지 않았습니다. 조건을 변경해 보세요.</p><UButton :disabled="busy || sending" @click="request.project = ''; generate()">전체 프로젝트로 다시 만들기</UButton></section>
    <div v-if="generated && evidence.length" class="assistant-review">
      <section class="data-panel"><h2>참조한 원본 이슈 근거 · {{ evidence.length }}건</h2><p>{{ isPrivate ? 'Jira 조회' : 'Mock 데이터' }} 기준 시각: {{ dataAsOf }} · 아래 updatedAt은 마지막 수정 시각입니다.</p><ul class="assistant-evidence"><li v-for="issue in evidence" :key="issue.key"><strong>{{ issue.key }} · {{ issue.summary }}</strong><p>상태: {{ statusLabels[issue.status] }} (원본: {{ issue.sourceStatus }}) · 담당자: {{ issue.assignee?.displayName ?? '미지정' }}</p><p><template v-if="issue.discipline">직무: <IssueDiscipline :issue="issue" /> · </template>기한: {{ issue.dueDate ?? '미지정' }} · updatedAt: <time :datetime="issue.updatedAt">{{ issue.updatedAt }}</time></p></li></ul></section>
      <section class="data-panel"><h2>생성된 초안 · {{ approved ? '확정 완료' : '검토 필요' }}</h2><label for="assistant-draft">근거와 비교하고 직접 수정해 주세요</label><textarea id="assistant-draft" ref="editor" v-model="draft" :disabled="busy || sending" rows="18" /><div class="assistant-actions"><UButton color="neutral" variant="outline" :disabled="busy || sending || !draft.trim()" @click="copy">복사하기</UButton><UButton :disabled="busy || sending || changed || !draft.trim() || approved" @click="() => { approved = true }">최종 승인(확정 완료)</UButton></div><p role="status" aria-live="polite">{{ message }} {{ approved ? '이 화면에서 확정했어요. 확정만으로 전송·저장하지 않으며 수정하면 다시 검토해야 해요.' : '' }}</p><div class="assistant-actions"><UButton :loading="sending" :disabled="busy || sending || changed || !approved || request.tone !== 'channel' || !draft.trim() || draft.trim().length > 5000" @click="send">Teams 채널 전송 확인</UButton></div><p>채널 공지용 초안만 전송할 수 있습니다(최대 5,000자). 1:1·그룹 채팅은 지원하지 않습니다. 자동 재시도하지 않습니다.</p><p role="status" aria-live="polite">{{ sendResult }}</p></section>
    </div>
  </div>
</template>
<style scoped>
.assistant-templates, .assistant-review { display: grid; gap: 1rem; }
.assistant-page fieldset { border: 0; padding: 0; margin-bottom: 1.25rem; min-width: 0; }
.assistant-page legend { font-weight: 700; margin-bottom: .75rem; }
.assistant-card { display: flex; align-items: flex-start; flex-wrap: wrap; gap: .5rem; border: 1px solid var(--ui-border); border-radius: .75rem; padding: 1rem; cursor: pointer; }
.assistant-card.selected { border-color: var(--ui-primary); background: var(--ui-bg-elevated); }
.assistant-card span { width: 100%; color: var(--ui-text-muted); }
.assistant-conditions { display: grid; gap: 1rem; }
.assistant-conditions label { display: grid; gap: .5rem; }
.assistant-page select, .assistant-conditions input, .assistant-page textarea { width: 100%; min-width: 0; border: 1px solid var(--ui-border); border-radius: .5rem; padding: .65rem; background: var(--ui-bg); color: var(--ui-text); }
.assistant-page textarea { margin: .75rem 0; resize: vertical; }
.assistant-review > *, .assistant-card strong { min-width: 0; overflow-wrap: anywhere; }
.assistant-actions { display: flex; flex-wrap: wrap; gap: .75rem; }
.assistant-evidence { list-style: none; padding: 0; }
.assistant-evidence li { border-bottom: 1px solid var(--ui-border); padding: 1rem 0; }
@media (min-width: 1024px) { .assistant-templates { grid-template-columns: repeat(3, minmax(0, 1fr)); } .assistant-review { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
