<script setup lang="ts">
import { z } from 'zod'
import { issueSchema, countIssues, statusLabels } from '~/shared/issues'
import { defaultWeeklyPeriods, buildWeeklyReport, weeklyRequestSchema } from '~/shared/reports'
import { privateJiraErrorMessage } from '~/shared/private-jira-errors'
definePageMeta({ layout: false })
useHead({ title: 'LOCAL 비공개 업무 · AX WorkHub', meta: [{ name: 'robots', content: 'noindex, nofollow' }, { name: 'referrer', content: 'no-referrer' }] })
const resultSchema = z.object({ issues: z.array(issueSchema), duplicateCount: z.number().int().nonnegative(), dataAsOf: z.iso.datetime(), complete: z.boolean() })
const snapshot = shallowRef<z.infer<typeof resultSchema> | null>(null)
const connected = ref(false)
const busy = ref(false)
const ready = ref(false)
const message = ref('')
const expiresAt = ref(0)
const request = ref(defaultWeeklyPeriods())
const markdown = ref('')
const reportGenerated = ref(false)
const counts = computed(() => countIssues(snapshot.value?.issues ?? []))
let timer: ReturnType<typeof setInterval> | undefined
let active: AbortController | undefined
function clearData() { snapshot.value = null; markdown.value = ''; reportGenerated.value = false; connected.value = false }
async function initialize() {
  try {
    const status = await $fetch('/api/private-jira/status')
    connected.value = status.connected; expiresAt.value = status.expiresAt; ready.value = true
  } catch { message.value = '로컬 전용 실행이 필요합니다. npm run dev:jira로 시작한 뒤 127.0.0.1:3100에 접속해 주세요.' }
}
async function run(action: () => Promise<void>) {
  if (busy.value) return
  busy.value = true; message.value = ''; active = new AbortController()
  try { await action() } catch (error) { message.value = privateJiraErrorMessage(error) }
  finally { busy.value = false; active = undefined }
}
async function connect() {
  await run(async () => {
    await initialize()
    if (!ready.value) return
    const result = await $fetch('/api/private-jira/connect', { method: 'POST', signal: active?.signal })
    if (result.authorizationUrl) window.location.assign(result.authorizationUrl)
    else { connected.value = result.connected; message.value = '연결했습니다. 먼저 표본을 조회해 주세요.' }
  })
}
async function load(full: boolean) {
  await run(async () => {
    const result = resultSchema.parse(await $fetch('/api/private-jira/issues', { method: 'POST', body: { full }, signal: active?.signal }))
    snapshot.value = result; markdown.value = ''; reportGenerated.value = false
    message.value = result.complete ? '전체 조회가 완료됐습니다. 수집 중 원본 변경에 따른 차이가 있을 수 있습니다.' : '최대 20개 표본입니다. 전체 건수·보고서로 사용하지 않습니다.'
  })
}
async function disconnect() {
  active?.abort(); clearData()
  try { await $fetch('/api/private-jira/disconnect', { method: 'POST' }); message.value = '연결과 메모리 데이터를 지웠습니다. 클립보드는 별도로 지워 주세요.' }
  catch { message.value = '화면 데이터는 지웠습니다. 서버 삭제 확인이 실패했으므로 로컬 서버를 종료해 주세요.' }
  ready.value = false
  await initialize()
}
function generate() {
  if (!snapshot.value?.complete) return
  const parsed = weeklyRequestSchema.safeParse({ ...request.value, projectKeys: ['LOCAL'] })
  if (!parsed.success) { message.value = '전주·금주 날짜 범위와 순서를 확인해 주세요.'; return }
  if (markdown.value && !window.confirm('수정한 초안을 새 보고서로 바꿀까요?')) return
  markdown.value = buildWeeklyReport(snapshot.value.issues, parsed.data, { dataAsOf: snapshot.value.dataAsOf, generatedAt: new Date().toISOString(), duplicateCount: snapshot.value.duplicateCount }).markdown
  reportGenerated.value = true; message.value = '규칙 기반 초안을 생성했습니다. 담당자와 상태를 확인해 주세요.'
}
async function copy() {
  try { await navigator.clipboard.writeText(markdown.value); message.value = '복사했습니다. 업무 내용은 클립보드에 남으므로 사용 후 지워 주세요.' }
  catch { message.value = '복사하지 못했습니다. 아래 편집 영역에서 직접 선택해 복사해 주세요.' }
}
function hideData() { snapshot.value = null; markdown.value = ''; reportGenerated.value = false }
onMounted(async () => {
  await initialize()
  if (new URLSearchParams(window.location.search).get('connection') === 'failed') {
    message.value = '인증이 완료되지 않았습니다. 사이트 동의와 로컬 callback 허용 설정을 확인한 뒤 다시 연결해 주세요.'
    history.replaceState(null, '', '/private-jira')
  }
  window.addEventListener('pagehide', hideData)
  timer = setInterval(() => { if (expiresAt.value && Date.now() >= expiresAt.value) { active?.abort(); clearData(); ready.value = false; message.value = '30분 연결 시간이 만료됐습니다. 화면을 새로고침해 다시 연결해 주세요.' } }, 1000)
})
onBeforeUnmount(() => {
  if (timer) clearInterval(timer)
  active?.abort(); clearData(); window.removeEventListener('pagehide', hideData)
  void $fetch('/api/private-jira/disconnect', { method: 'POST', keepalive: true }).catch(() => {})
})
</script>

<template>
  <main class="private-jira-page">
    <header><p>AX WorkHub · 로컬 전용</p><h1>LOCAL 비공개 업무</h1><p>실제 Jira 읽기 전용 · 파일 저장 없음 · AI 호출 없음</p></header>
    <p>이 화면은 기존 Mock 화면과 분리됩니다. 업무 내용은 이 화면에서만 검토하고 외부로 공유하지 마세요. 연결은 30분 후 만료됩니다.</p>
    <div class="private-actions">
      <button :disabled="!ready || busy || connected" @click="connect">{{ connected ? 'MCP 연결됨' : 'Atlassian 계정으로 연결' }}</button>
      <button :disabled="!connected || busy" @click="load(false)">20개 표본 조회</button>
      <button :disabled="!connected || busy" @click="load(true)">전체 조회 (최대 5,000개)</button>
      <button :disabled="!ready" @click="disconnect">연결 해제 · 데이터 지우기</button>
    </div>
    <p v-if="busy" role="status">요청을 처리하고 있습니다. 전체 조회는 시간이 걸릴 수 있습니다. 연결 해제로 취소할 수 있습니다.</p>
    <p v-if="message" role="status" aria-live="polite">{{ message }}</p>
    <template v-if="snapshot">
      <section><h2>{{ snapshot.complete ? '전체 조회 결과' : '표본 결과 · 전체 아님' }}</h2><p>수집 완료: {{ snapshot.dataAsOf }} · {{ counts.total }}건 · 중복 제거 {{ snapshot.duplicateCount }}건</p><p>예정 {{ counts.todo }} · 진행 {{ counts.in_progress }} · 완료 {{ counts.done }} · 미분류 {{ counts.unknown }}</p><p>updatedAt 기준 현재 스냅샷입니다. 과거 상태·완료 시점·계획을 복원하지 않습니다.</p></section>
      <section><h2>업무 목록</h2><p v-if="!snapshot.issues.length">조회된 업무가 없습니다.</p><ul><li v-for="issue in snapshot.issues" :key="issue.key"><strong>{{ issue.key }} · {{ issue.summary }}</strong><p>{{ statusLabels[issue.status] }} · 담당: {{ issue.assignee?.displayName ?? '미지정' }} · 직무 미분류</p><p v-if="issue.status === 'unknown'">원본 상태: {{ issue.sourceStatus }}</p><time :datetime="issue.updatedAt">{{ issue.updatedAt }}</time></li></ul></section>
      <section><h2>주간 보고서</h2><p v-if="!snapshot.complete">전체 조회를 완료하면 보고서를 생성할 수 있습니다.</p>
        <fieldset :disabled="!snapshot.complete || busy"><legend>보고 기간 (한국 시간)</legend><div v-for="period in (['previous', 'current'] as const)" :key="period" class="private-dates"><label :for="`${period}-start`">{{ period === 'previous' ? '전주' : '금주' }} 시작일</label><input :id="`${period}-start`" v-model="request[period].startDate" type="date"><label :for="`${period}-end`">종료일</label><input :id="`${period}-end`" v-model="request[period].endDate" type="date"></div><button @click="generate">규칙 기반 초안 생성</button></fieldset>
        <template v-if="reportGenerated"><label for="private-report">초안 검토·수정</label><textarea id="private-report" v-model="markdown" rows="18" spellcheck="false" /><p>복사하면 실제 업무가 클립보드에 남습니다.</p><button :disabled="!markdown || busy" @click="copy">검토한 Markdown 복사</button><p>근거 업무는 위 조회 목록입니다. 보고서 편집은 Jira 원본을 바꾸지 않습니다.</p></template>
      </section>
    </template>
  </main>
</template>

<style scoped>
.private-jira-page { max-width: 1100px; margin: auto; padding: 24px; color: #172033; }
h1 { font-size: 1.8rem; font-weight: 700; } h2 { font-size: 1.25rem; font-weight: 700; margin-bottom: 12px; }
p { margin: 10px 0; overflow-wrap: anywhere; } section { margin-top: 24px; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; }
.private-actions { display: flex; flex-wrap: wrap; gap: 10px; margin: 20px 0; }
button { padding: 10px 14px; border: 1px solid #64748b; border-radius: 6px; background: white; cursor: pointer; } button:disabled { opacity: .5; cursor: default; }
button:focus-visible, input:focus-visible, textarea:focus-visible { outline: 3px solid #2563eb; outline-offset: 2px; }
li { padding: 14px 0; border-bottom: 1px solid #cbd5e1; overflow-wrap: anywhere; }
textarea { display: block; width: 100%; margin: 12px 0; border: 1px solid #64748b; padding: 12px; }
.private-dates { display: flex; gap: 10px; flex-wrap: wrap; align-items: center; margin: 14px 0; } input { border: 1px solid #64748b; padding: 8px; min-width: 0; }
@media (max-width: 480px) { .private-jira-page { padding: 16px; } section { padding: 12px; } .private-dates { display: grid; grid-template-columns: 1fr; } }
</style>
