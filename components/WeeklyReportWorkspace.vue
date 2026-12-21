<script setup lang="ts">
import { projectsResponseSchema } from '~/shared/issues'
import { resolveDefaultProject } from '~/shared/preferences'
import { weeklyRequestSchema, weeklyResponseSchema, type WeeklyRequest } from '~/shared/reports'
import { renderWeeklyDocument, exportReportMarkdown, remarksSchema, toMonthSchema, toTableDraftSchema, toTableSchema, toTableValidationMessages, TO_STORAGE_KEY } from '~/shared/to-table'
useHead({ title: '주간 보고서 · AX WorkHub' })
const store = useReportStore()
const preferences = usePreferences()
watch(() => preferences.excludedAssigneeIds, ids => {
  if (ids.length || store.request.excludedAssigneeIds) store.request.excludedAssigneeIds = [...ids]
}, { immediate: true, deep: true, flush: 'sync' })
const { isPrivate, canPersistTemplate, source } = await useWorkspaceMode()
const revision = useState('workspace-revision', () => 0)
const reportRefreshing = useState('workspace-report-refreshing', () => false)
const snapshotAt = useState('workspace-snapshot-at', () => '')
const statusEpoch = useState('workspace-status-epoch', () => 0)
let activeRequest: AbortController | undefined
onBeforeUnmount(() => activeRequest?.abort())
const projects = await useFetch('/api/projects', { transform: value => projectsResponseSchema.parse(value) })
const showCompletionReview = ref(true)
const defaultsSnapshot = () => JSON.stringify({ ...store.request, excludedAssigneeIds: undefined })
const initialRequest = defaultsSnapshot()
function applyDefaults() {
  const project = resolveDefaultProject(preferences.values, source.value, preferences.localProject, projects.data.value?.projects ?? [])
  store.request.projectKeys = project ? [project] : []
  showCompletionReview.value = preferences.values.showCompletionReview
  store.defaultsApplied = true
}
watch(() => [preferences.loaded, projects.status.value, source.value], () => {
  if (!preferences.loaded || !source.value || projects.status.value !== 'success') return
  if (!store.defaultsApplied && !store.report) {
    if (defaultsSnapshot() === initialRequest) applyDefaults()
    else store.defaultsApplied = true
  }
}, { immediate: true })
onMounted(() => { showCompletionReview.value = preferences.values.showCompletionReview })
const busy = ref(false)
const copyBusy = ref(false)
const errorMessage = ref('')
const copyMessage = ref('')
const completionMessage = ref('')
function applyCompletions(keys: string[]) {
  if (busy.value || changedConditions.value) return
  try { store.addCompletions(keys); completionMessage.value = '선택한 완료 업무를 본문에 반영했습니다. 기한 집계는 유지됩니다.' }
  catch { completionMessage.value = '완료 업무를 반영하지 못했습니다. 생성 당시 조건과 완료 후보를 확인해 주세요. 기존 초안은 유지됩니다.' }
}
const validation = computed(() => weeklyRequestSchema.safeParse(store.request))
const validationMessages = computed(() => validation.value.success ? [] : [...new Set(validation.value.error.issues.map(issue => issue.message))])
const documentValid = computed(() => toTableSchema.safeParse(store.table).success && toMonthSchema.safeParse(store.month).success && remarksSchema.safeParse(store.remarks).success)
const preview = computed(() => documentValid.value ? renderWeeklyDocument(store.markdown, store.table, store.month, store.remarks) : '<p>TO 입력·기준 월·비고 길이를 확인하세요.</p>')
const templateMessage = ref('')
const templateValid = computed(() => toTableSchema.safeParse(store.template).success)
const templateErrors = computed(() => toTableValidationMessages(store.template))
const canFillSample = computed(() => canPersistTemplate.value && !isPrivate.value &&
  store.template.rows.every(row => Object.values(row).every(value => !value.trim())))
function fillSampleTemplate() {
  if (busy.value || !canFillSample.value) return
  store.template = toTableSchema.parse({ version: 1, title: store.template.title.trim() || '웹개발 TO', rows: [
    { group: '웹서비스', role: '프론트엔드 개발', duties: '샘플 화면 구현 및 사용성 개선', to: '1' }
  ] })
  templateMessage.value = '가상 샘플 TO를 채웠습니다. 보고서 생성을 누르세요. 자동 저장되지 않습니다.'
}
const previewElement = ref<HTMLElement>()
const fallbackText = ref('')
const fallbackEditor = ref<HTMLTextAreaElement>()
watch(() => [store.markdown, store.table, store.month, store.remarks], () => {
  fallbackText.value = ''; copyMessage.value = ''
}, { deep: true })
onMounted(() => {
  if (!canPersistTemplate.value || store.templateLoaded) return
  store.templateLoaded = true
  try {
    const saved = localStorage.getItem(TO_STORAGE_KEY)
    if (saved) {
      store.template = toTableDraftSchema.parse(JSON.parse(saved))
      if (!toTableSchema.safeParse(store.template).success) templateMessage.value = '저장된 양식의 필수 항목을 채워 주세요. 입력값은 유지했습니다.'
    }
  } catch { templateMessage.value = '저장된 기본 양식을 읽지 못했습니다. 빈 양식을 사용합니다.' }
})
function saveTemplate() {
  const parsed = toTableSchema.safeParse(store.template)
  if (!parsed.success) { templateMessage.value = 'TO 입력을 확인하세요.'; return }
  if (!canPersistTemplate.value) { templateMessage.value = '연결 모드를 확인하지 못해 저장하지 않았습니다. 현재 입력은 유지됩니다.'; return }
  try { localStorage.setItem(TO_STORAGE_KEY, JSON.stringify(parsed.data)); templateMessage.value = '이 브라우저에 기본 양식을 저장했습니다.' }
  catch { templateMessage.value = '저장하지 못했습니다. 현재 화면의 양식은 유지됩니다.' }
}
async function copyReport(rich: boolean) {
  if (copyBusy.value || !documentValid.value) return
  copyBusy.value = true; copyMessage.value = ''; fallbackText.value = ''
  const text = previewElement.value?.innerText ?? ''
  try {
    if (rich && navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      try {
        await navigator.clipboard.write([new ClipboardItem({ 'text/html': new Blob([preview.value], { type: 'text/html' }), 'text/plain': new Blob([text], { type: 'text/plain' }) })])
        copyMessage.value = '서식을 포함한 보고서를 복사했습니다. 붙여넣은 표를 확인하세요.'
        return
      } catch { /* 일반 텍스트 복사로 재시도합니다. */ }
    }
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
    await navigator.clipboard.writeText(text)
    copyMessage.value = rich ? '서식 복사를 사용할 수 없어 일반 텍스트로 복사했습니다.' : '일반 텍스트를 복사했습니다.'
  } catch {
    copyMessage.value = '복사하지 못했습니다. 아래 일반 텍스트를 선택해 직접 복사하세요.'
    fallbackText.value = text
    await nextTick(); fallbackEditor.value?.focus(); fallbackEditor.value?.select()
  } finally { copyBusy.value = false }
}
const confirmOpen = ref(false)
const pendingRequest = ref<WeeklyRequest | null>(null)
const editor = ref<HTMLTextAreaElement>()
const focusEditor = () => { editor.value?.focus(); editor.value?.select() }
const periods = [{ key: 'previous', label: '전주업무' }, { key: 'current', label: '금주업무' }] as const
const changedConditions = computed(() => store.report && store.generatedRequest && (JSON.stringify(store.request) !== store.generatedRequest || Boolean(isPrivate.value && snapshotAt.value !== store.report.dataAsOf)))
async function generate(request: WeeklyRequest) {
  if (busy.value || reportRefreshing.value) return
  busy.value = true
  if (isPrivate.value) { reportRefreshing.value = true; statusEpoch.value++ }
  errorMessage.value = ''; copyMessage.value = ''
  const startedAtRevision = revision.value
  activeRequest = new AbortController()
  try {
    const response = await $fetch<unknown>('/api/reports/weekly', { method: 'POST', body: request, retry: 0, signal: activeRequest.signal })
    if (startedAtRevision !== revision.value) return
    const result = weeklyResponseSchema.parse(response)
    if (isPrivate.value) snapshotAt.value = result.dataAsOf
    store.accept(result, request)
    completionMessage.value = ''
    if (isPrivate.value) await refreshNuxtData().catch(() => {})
  } catch {
    if (startedAtRevision !== revision.value) return
    if (isPrivate.value) snapshotAt.value = ''
    errorMessage.value = isPrivate.value ? 'Jira 전체 재조회 또는 보고서 생성에 실패했습니다. 기존 초안은 유지됩니다. 기존 초안은 최신 조회 결과가 아니므로 연결 상태를 확인한 뒤 다시 생성해 주세요.' : '보고서를 생성하지 못했습니다. 조건과 연결 상태를 확인하고 다시 시도해 주세요. 기존 초안은 유지됩니다.'
  }
  finally { busy.value = false; reportRefreshing.value = false; activeRequest = undefined }
}
function requestGeneration() {
  if (busy.value) return
  if (!toTableSchema.safeParse(store.template).success) { templateMessage.value = 'TO 기본 양식의 입력을 확인하세요.'; return }
  const parsed = weeklyRequestSchema.safeParse(store.request)
  if (!parsed.success) return
  const request = structuredClone(parsed.data)
  if (store.dirty) { pendingRequest.value = request; confirmOpen.value = true }
  else void generate(request)
}
function confirmGeneration() {
  const request = pendingRequest.value
  confirmOpen.value = false; pendingRequest.value = null
  if (request) void generate(request)
}
function restoreFocus() { pendingRequest.value = null; document.getElementById('report-generate')?.focus() }
function cancelGeneration() { confirmOpen.value = false }
async function copyMarkdown() {
  if (copyBusy.value) return
  copyBusy.value = true; copyMessage.value = ''; fallbackText.value = ''
  if (!documentValid.value) { copyBusy.value = false; copyMessage.value = 'TO 입력·기준 월·비고 길이를 확인하세요.'; return }
  const text = exportReportMarkdown(store.markdown, store.table, store.month, store.remarks)
  try {
    if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable')
    await navigator.clipboard.writeText(text)
    copyMessage.value = '편집한 Markdown을 복사했습니다.'
  } catch {
    copyMessage.value = '복사하지 못했습니다. 아래 Markdown을 선택해 직접 복사하세요.'
    fallbackText.value = text
    await nextTick(); fallbackEditor.value?.focus(); fallbackEditor.value?.select()
  } finally { copyBusy.value = false }
}
</script>
<template>
  <div class="page-content report-page">
    <div class="page-heading"><div><p class="eyebrow">Weekly Report</p><h1>주간 보고서</h1><p class="page-description">기간별 업무를 검토·수정하고 서식 또는 일반 텍스트로 복사하세요.</p></div><UBadge color="neutral" variant="subtle">규칙 기반 · {{ isPrivate ? '로컬 Jira' : 'Mock' }}</UBadge></div>
    <p class="report-policy">Jira 기한으로 전주·금주를 구분합니다. 시작일·종료일을 모두 포함하며 기한 미지정은 보고서에서 숨깁니다. 기한은 예정 일정이며 실제 수행·완료일을 뜻하지 않습니다. 상태는 공통 분류와 Jira 원본 상태를 함께 표시합니다. 담당자는 조회 시점의 현재 담당자이며 실제 완료 행위자를 뜻하지 않습니다.</p>
    <div v-if="canFillSample" class="report-actions"><UButton type="button" :disabled="busy" @click="fillSampleTemplate">샘플 TO 채우기</UButton></div>
    <details class="data-panel"><summary>반복 사용할 TO 기본 양식</summary><p>{{ canPersistTemplate ? '저장 버튼을 누른 TO 기본 양식만 이 브라우저에 저장합니다. Jira 연결·해제·재조회와 관계없이 유지됩니다. 인증정보는 입력하지 마세요.' : '모드를 확인하지 못해 저장이 제한됩니다. 입력값은 유지합니다.' }} 보고서에서는 월 기준 공통 표 한 개로 사용합니다.</p><ToTableEditor v-model="store.template" label="기본 양식" :disabled="busy" /><UButton type="button" :disabled="busy || !templateValid" @click="saveTemplate">{{ canPersistTemplate ? '기본 양식 저장' : '기본 양식 적용' }}</UButton></details>
    <p role="status" aria-live="polite">{{ templateMessage }}</p>
    <form class="data-panel report-form" :aria-busy="busy" @submit.prevent="requestGeneration">
      <p class="source-note">담당자 집계 제외 설정: {{ preferences.excludedAssigneeIds.length }}명 · <NuxtLink to="/settings">설정에서 변경·해제</NuxtLink>. 변경된 제외 조건은 다시 생성할 때 본문·근거·완료 후보에 반영합니다.</p>
      <UButton type="button" color="neutral" variant="outline" :disabled="busy || !preferences.loaded || !source || projects.status.value !== 'success'" @click="applyDefaults">저장한 기본 설정 적용</UButton>
      <div class="report-periods"><fieldset v-for="period in periods" :key="period.key" :disabled="busy"><legend>{{ period.label }}</legend><div class="report-date-row"><label :for="`${period.key}-start`">시작일<input :id="`${period.key}-start`" v-model="store.request[period.key].startDate" type="date" required :aria-invalid="!validation.success" aria-describedby="report-validation"></label><label :for="`${period.key}-end`">종료일<input :id="`${period.key}-end`" v-model="store.request[period.key].endDate" type="date" required :aria-invalid="!validation.success" aria-describedby="report-validation"></label></div></fieldset></div>
      <fieldset class="report-projects" :disabled="busy || projects.status.value === 'pending'"><legend>프로젝트 <small>선택하지 않으면 전체</small></legend><label v-for="project in projects.data.value?.projects ?? []" :key="project.key"><input v-model="store.request.projectKeys" type="checkbox" :value="project.key">{{ project.name }}</label></fieldset>
      <p v-if="projects.status.value === 'pending'" role="status">프로젝트를 불러오는 중입니다.</p>
      <div v-if="projects.error.value" role="alert"><p>프로젝트 목록을 불러오지 못했습니다.</p><UButton type="button" color="neutral" variant="outline" @click="projects.refresh()">프로젝트 다시 불러오기</UButton></div>
      <div id="report-validation" aria-live="polite"><p v-for="message in validationMessages" :key="message" class="report-error">{{ message }}</p></div>
      <div v-if="!templateValid" role="alert" class="report-error"><p>TO 기본 양식의 필수 항목을 채운 뒤 보고서를 생성하세요.</p><ul><li v-for="(message, index) in templateErrors" :key="index">{{ message }}</li></ul></div>
      <div class="report-actions"><UButton id="report-generate" type="submit" class="refresh-button" :disabled="busy || !templateValid || !validation.success || Boolean(projects.error.value) || projects.status.value === 'pending'" :loading="busy">{{ busy ? '보고서 생성 중' : '보고서 생성' }}</UButton><span v-if="store.dirty">수정된 초안이 있습니다.</span></div>
      <p v-if="busy" role="status" aria-live="polite">{{ isPrivate ? 'Jira 전체 재조회 후 보고서를 생성하는 중입니다.' : '보고서를 생성하는 중입니다.' }} 기존 초안은 결과가 준비될 때까지 유지됩니다.</p>
      <p v-else-if="isPrivate" class="source-note">보고서 생성 시 Jira 전체를 다시 조회합니다. 최신 전체 조회가 성공한 결과로만 생성하며 조회 실패 시 기존 데이터를 대신 사용하지 않습니다.</p>
      <p v-if="errorMessage" role="alert" class="report-error">{{ errorMessage }}</p>
    </form>
    <template v-if="store.report">
      <p v-if="changedConditions" class="report-policy" role="status">선택 조건이 생성 당시와 다릅니다. 아래 결과와 근거는 생성 당시 조건을 기준으로 합니다.</p>
      <p v-if="store.report && isPrivate && snapshotAt !== store.report.dataAsOf" class="report-policy" role="status">Jira 조회 기준이 변경됐거나 최신 조회가 확인되지 않았습니다. 기존 편집은 유지되며 보고서를 다시 생성해야 최신 근거를 반영합니다.</p>
      <section class="data-panel report-evidence" aria-labelledby="report-evidence-title"><h2 id="report-evidence-title">생성 근거</h2><p class="source-note">{{ isPrivate ? 'Jira 조회' : 'Mock' }} 기준: {{ store.report.dataAsOf }} · 생성: {{ store.report.generatedAt }} · 규칙 기반 생성, AI 호출 없음</p><p>전체 입력 중복 {{ store.report.duplicateCount }}건 제거 · 프로젝트 제외 {{ store.report.projectExcludedCount }}건 · 담당자 설정 제외 {{ store.report.assigneeExcludedIssues.length }}건 · 기한이 기간 밖 {{ store.report.periodExcludedCount }}건 · 기한 미지정 숨김 {{ store.report.undatedIssues?.length ?? 0 }}건 (기간 본문 미포함 {{ store.report.excludedCount }}건)</p><div class="report-periods"><div v-for="period in periods" :key="period.key"><h3>{{ period.label }} ({{ store.report.periods[period.key].startDate }} ~ {{ store.report.periods[period.key].endDate }})</h3><p :data-testid="`source-${period.key}`">{{ store.report.sourceIssueKeys[period.key].join(', ') || '해당 기간 업무 없음' }}</p></div></div><p class="source-note">중복은 전체 입력에서 먼저 제거합니다. 제외 건수는 중복 제거 후 계산하며, 근거는 편집 내용에 맞춰 자동 변경되지 않습니다.</p></section>
      <ReportPeriodDiagnostics v-if="store.report.basis === 'dueDate'" :report="store.report" />
      <p v-else role="status">기한 기준·새 양식을 적용하려면 보고서를 다시 생성하세요. 현재 편집한 초안은 유지됩니다.</p>
      <UButton type="button" color="neutral" variant="outline" :aria-expanded="showCompletionReview" aria-controls="completion-review-region" @click="() => { showCompletionReview = !showCompletionReview }">완료 업무 후보 검토 {{ showCompletionReview ? '숨기기' : '표시' }}</UButton>
      <div id="completion-review-region" v-show="showCompletionReview"><ReportCompletionReview :report="store.report" :busy="busy" :stale="Boolean(changedConditions)" :applied-keys="store.completionAdditions" :message="completionMessage" @apply="applyCompletions" /></div>
      <AssigneeExclusionNotice :issues="store.report.assigneeExcludedIssues" scope="생성 당시 선택 프로젝트·전체 기간" />
      <section class="data-panel"><h2>월 기준 공통 TO 표</h2><p>보고서 상단에 한 번 표시합니다. 기준 월은 TO 표에만 적용되며 전주·금주 업무 조회 기간은 바꾸지 않습니다. 월별 이력은 저장하지 않습니다.</p><label class="report-month">TO 기준 월<input id="to-month" v-model="store.month" type="month" required :disabled="busy" :aria-invalid="!toMonthSchema.safeParse(store.month).success" :aria-describedby="!toMonthSchema.safeParse(store.month).success ? 'to-month-error' : undefined"></label><p v-if="!toMonthSchema.safeParse(store.month).success" id="to-month-error" role="alert">TO 기준 월을 선택하세요.</p><ToTableEditor v-model="store.table" label="공통 TO" :disabled="busy" /></section>
      <div class="report-actions"><UButton :disabled="busy || copyBusy || !documentValid" @click="copyReport(true)">서식 복사</UButton><UButton color="neutral" variant="outline" :disabled="busy || copyBusy || !documentValid" @click="copyReport(false)">일반 텍스트 복사</UButton></div>
      <textarea v-if="fallbackText" ref="fallbackEditor" v-model="fallbackText" aria-label="직접 복사용 텍스트" readonly class="copy-fallback" />
      <div class="report-editor-grid">
        <section class="data-panel"><div class="report-editor-heading"><h2><label for="report-markdown">Markdown 편집</label></h2><UButton color="neutral" variant="outline" :disabled="busy || copyBusy || !documentValid" :loading="copyBusy" @click="copyMarkdown">Markdown 복사</UButton></div><p id="report-draft-note" class="source-note">초안은 화면 이동 시 유지되지만 새로고침하면 사라집니다. 편집은 원본 업무를 변경하지 않습니다.</p><textarea id="report-markdown" ref="editor" v-model="store.markdown" :disabled="busy" aria-describedby="report-draft-note" spellcheck="false" /><p v-if="copyMessage" role="status" aria-live="polite">{{ copyMessage }}</p><UButton type="button" color="neutral" variant="ghost" @click="focusEditor">편집 내용 전체 선택</UButton></section>
        <section class="data-panel"><h2 id="report-preview-title">미리보기</h2><p class="source-note">HTML 실행과 외부 이미지 로딩은 허용하지 않습니다.</p><div ref="previewElement" class="report-preview" role="region" aria-labelledby="report-preview-title" v-html="preview" /></section>
      </div>
      <section class="data-panel report-remarks"><h2><label for="report-remarks">특이사항·비고</label></h2><p id="report-remarks-note" class="source-note">이번 주의 특이사항과 비고를 작성하세요. 보고서 맨 아래에 입력한 줄바꿈을 유지해 표시합니다. 새로 생성하면 비워집니다.</p><textarea id="report-remarks" v-model="store.remarks" :disabled="busy" maxlength="10000" aria-describedby="report-remarks-note" rows="5" /><p class="source-note">{{ store.remarks.length.toLocaleString('ko-KR') }} / 10,000자</p></section>
    </template>
    <section v-else class="workspace-message"><h2>아직 생성한 보고서가 없습니다.</h2><p>전주·금주 기간과 프로젝트를 선택한 뒤 보고서를 생성하세요.</p></section>
    <UModal v-model:open="confirmOpen" title="수정한 초안을 덮어쓸까요?" description="새 보고서를 생성하면 현재 편집 내용이 교체됩니다. 취소하면 초안이 유지됩니다." @after:leave="restoreFocus"><template #body><div class="report-actions"><UButton color="neutral" variant="outline" @click="cancelGeneration">취소</UButton><UButton @click="confirmGeneration">덮어쓰고 생성</UButton></div></template></UModal>
  </div>
</template>
