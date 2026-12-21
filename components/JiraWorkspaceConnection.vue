<script setup lang="ts">
import { privateJiraErrorMessage } from '~/shared/private-jira-errors'
import { issuesResponseSchema } from '~/shared/issues'
import { z } from 'zod'
const fullSnapshotSchema = issuesResponseSchema.extend({ complete: z.literal(true) })
const busy = ref(false)
const connected = ref(false)
const message = ref('Jira에 연결하고 전체 조회를 완료하면 업무 화면을 사용할 수 있습니다.')
const snapshotAt = useState('workspace-snapshot-at', () => '')
const reportRefreshing = useState('workspace-report-refreshing', () => false)
const statusEpoch = useState('workspace-status-epoch', () => 0)
const revision = useState('workspace-revision', () => 0)
const report = useReportStore()
const filters = useIssuesStore()
const preferences = usePreferencesStore()
let timer: ReturnType<typeof setInterval> | undefined
let active: AbortController | undefined
let disposed = false
function clearViews() {
  report.clearPrivateData(); filters.projectKey = ''
  clearNuxtData(key => key !== 'workspace-mode')
  revision.value++
}
async function status() {
  if (reportRefreshing.value) return
  const startedAtRevision = revision.value
  const startedAtEpoch = statusEpoch.value
  try {
    const result = await $fetch('/api/private-jira/status', { retry: 0 })
    if (disposed || reportRefreshing.value || startedAtRevision !== revision.value || startedAtEpoch !== statusEpoch.value) return
    if (!result.connected) { preferences.localProject = '' }
    if ((connected.value && !result.connected) || (snapshotAt.value && snapshotAt.value !== result.snapshotAt)) clearViews()
    connected.value = result.connected; snapshotAt.value = result.snapshotAt
  } catch { if (!disposed && !reportRefreshing.value && startedAtRevision === revision.value && startedAtEpoch === statusEpoch.value) { connected.value = false; preferences.localProject = ''; clearViews(); message.value = '연결 상태를 확인하지 못했습니다. 다시 연결해 주세요.' } }
}
async function run(task: (signal: AbortSignal) => Promise<void>) {
  if (busy.value || reportRefreshing.value) return
  busy.value = true; active = new AbortController()
  try { await task(active.signal) }
  catch (error) { if (!disposed) message.value = privateJiraErrorMessage(error) }
  finally { busy.value = false; active = undefined }
}
function connect() {
  void run(async signal => {
    await status()
    const result = await $fetch('/api/private-jira/connect', { method: 'POST', signal, retry: 0 })
    if (disposed) return
    if (result.authorizationUrl) window.location.assign(result.authorizationUrl)
    else { connected.value = result.connected; message.value = '연결했습니다. 전체 조회를 진행해 주세요.' }
  })
}
function load() {
  void run(async signal => {
    clearViews()
    try {
      const result = fullSnapshotSchema.parse(await $fetch('/api/private-jira/issues', { method: 'POST', body: { full: true }, signal, retry: 0 }))
      if (!disposed) message.value = `전체 조회 완료 · ${result.issues.length}건 · 기준 시각 ${result.dataAsOf}`
    } finally {
      if (!disposed) { clearViews(); await status(); await refreshNuxtData() }
    }
  })
}
async function disconnect() {
  preferences.localProject = ''
  active?.abort(); connected.value = false; clearViews()
  try { await $fetch('/api/private-jira/disconnect', { method: 'POST', retry: 0 }); message.value = 'Jira 연결과 보고서 데이터를 지웠습니다. 저장한 TO 기본 양식은 유지합니다. 클립보드는 별도로 지워 주세요.' }
  catch { message.value = '화면 데이터는 지웠습니다. 서버 삭제 확인이 실패했으므로 로컬 서버를 종료해 주세요.' }
  finally { if (!disposed) { snapshotAt.value = ''; clearViews(); await refreshNuxtData() } }
}
function hide() { active?.abort(); preferences.localProject = ''; clearViews() }
onMounted(async () => {
  await status()
  window.addEventListener('pagehide', hide)
  window.addEventListener('pageshow', status)
  timer = setInterval(() => { if (!busy.value) void status() }, 10_000)
})
onBeforeUnmount(() => {
  disposed = true; active?.abort()
  if (timer) clearInterval(timer)
  window.removeEventListener('pagehide', hide); window.removeEventListener('pageshow', status)
})
</script>
<template>
  <section class="jira-connection data-panel" aria-label="로컬 Jira 연결">
    <strong>로컬 Jira · 읽기 전용</strong>
    <p>연결 후 전체 조회한 결과를 모든 업무 화면에서 사용합니다. Jira 이슈·인증정보·보고서 초안은 저장하거나 AI로 전송하지 않습니다. 사용자가 저장한 TO 기본 양식만 브라우저에 유지됩니다.</p>
    <p>직무 레이블: 기획 → 기획 · 프론트엔드 → FE · 백엔드 → BE. 프론트엔드·백엔드를 함께 선택하면 FE/BE로 표시하며, 기획과 개발을 함께 선택하면 확인이 필요합니다. Jira에서 레이블을 바꾼 뒤에는 전체 재조회해 주세요.</p>
    <p>로컬 연결은 30분 후 자동 해제되지 않습니다. 직접 연결을 해제하거나 로컬 서버를 종료하면 정리됩니다. Atlassian 인증이 만료·철회되면 다시 연결해야 할 수 있습니다.</p>
    <p>상단 전체 재조회·연결 해제·연결 유실 시 보고서 초안과 공통 TO를 초기화합니다. 보고서 생성 버튼은 전체 재조회 성공 후 새 보고서로 교체하며 실패하면 기존 초안을 유지합니다. 반복 사용할 TO 기본 양식은 유지합니다.</p>
    <div class="report-actions">
      <UButton :disabled="busy || reportRefreshing || connected" @click="connect">{{ connected ? 'Jira 연결됨' : 'Atlassian 계정으로 연결' }}</UButton>
      <UButton :disabled="busy || reportRefreshing || !connected" @click="load">{{ busy || reportRefreshing ? '요청 처리 중' : 'Jira 전체 조회 · 새로고침' }}</UButton>
      <UButton color="neutral" variant="outline" @click="disconnect">연결 해제 · 데이터 지우기</UButton>
    </div>
    <p role="status" aria-live="polite">{{ message }}</p>
  </section>
</template>
<style scoped>
.jira-connection { margin: 1rem; overflow-wrap: anywhere; }
.jira-connection p { margin: .75rem 0; }
</style>
