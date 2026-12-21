<script setup lang="ts">
import { issuesResponseSchema, projectsResponseSchema, formatIssueStatus } from '~/shared/issues'
import { summarizeResources, concentrationThreshold } from '~/shared/resource'
import { resolveDefaultProject } from '~/shared/preferences'
import { partitionAssignees } from '~/shared/assignee-scope'
import { z } from 'zod'
useHead({ title: '리소스 · AX WorkHub' })
const preferences = usePreferences()
const { source, isPrivate } = await useWorkspaceMode()
const projects = await useFetch('/api/projects', { transform: value => projectsResponseSchema.parse(value) })
const response = await useFetch('/api/issues', { transform: value => issuesResponseSchema.parse(value) })
const projectKey = ref('')
const selectedId = ref<string | null | undefined>(undefined)
const scoped = computed(() => partitionAssignees((response.data.value?.issues ?? []).filter(issue => !projectKey.value || issue.project.key === projectKey.value), preferences.excludedAssigneeIds))
const summary = computed(() => summarizeResources(scoped.value.includedIssues))
const selected = computed(() => summary.value.assignees.find(group => group.id === selectedId.value))
let initialized = false
watch(() => [preferences.loaded, projects.status.value, source.value], () => {
  if (initialized || !preferences.loaded || projects.status.value !== 'success' || !source.value) return
  projectKey.value = resolveDefaultProject(preferences.values, source.value, preferences.localProject, projects.data.value?.projects ?? [])
  initialized = true
}, { immediate: true })
watch(projectKey, () => { selectedId.value = undefined })
watch(() => projects.data.value?.projects, list => {
  if (projects.status.value === 'success' && projectKey.value && !list?.some(project => project.key === projectKey.value)) projectKey.value = ''
})
watch(summary, value => { if (!value.assignees.some(group => group.id === selectedId.value)) selectedId.value = undefined })
const refreshing = ref(false)
const refreshError = ref('')
const workspaceRefreshing = useState('workspace-report-refreshing', () => false)
const snapshotAt = useState('workspace-snapshot-at', () => '')
const statusEpoch = useState('workspace-status-epoch', () => 0)
let active: AbortController | undefined
let disposed = false
onBeforeUnmount(() => { disposed = true; active?.abort() })
const pending = computed(() => refreshing.value || response.status.value === 'pending' || projects.status.value === 'pending')
const failed = computed(() => Boolean(refreshError.value || response.error.value || projects.error.value))
async function retry() {
  if (refreshing.value || workspaceRefreshing.value) return
  refreshing.value = true; refreshError.value = ''
  if (isPrivate.value) { workspaceRefreshing.value = true; statusEpoch.value++ }
  active = new AbortController()
  try {
    if (isPrivate.value) {
      const result = issuesResponseSchema.extend({ complete: z.literal(true) }).parse(await $fetch('/api/private-jira/issues', { method: 'POST', body: { full: true }, retry: 0, signal: active.signal }))
      if (disposed) return
      snapshotAt.value = result.dataAsOf
      await refreshNuxtData()
    } else {
      await Promise.all([projects.refresh(), response.refresh()])
    }
  } catch { if (!disposed) { refreshError.value = '전체 재조회에 실패했습니다.'; if (isPrivate.value) snapshotAt.value = '' } }
  finally { refreshing.value = false; workspaceRefreshing.value = false; active = undefined }
}
</script>
<template>
  <div class="page-content resource-page">
    <div class="page-heading"><div><p class="eyebrow">Resource</p><h1>리소스</h1><p class="page-description">담당자·직무별 업무 분포와 근거 이슈를 확인하세요.</p></div><UBadge color="neutral" variant="subtle">{{ source === 'jira' ? '로컬 Jira' : source === 'mock' ? 'Mock' : '모드 확인 필요' }}</UBadge></div>
    <p class="source-note">{{ isPrivate ? '목록 다시 불러오기를 누르면 Jira 전체를 재조회한 최신 결과로 집계합니다.' : source === 'mock' ? '기존 /api/issues의 합성 Mock 이슈를 집계합니다.' : '연결 모드를 확인하지 못했습니다.' }} 활성 이슈는 진행 중+예정입니다. 계정 활성 여부와 실제 투입 시간은 추정하지 않습니다.</p>
    <div class="filter-bar"><label for="resource-project">프로젝트</label><select id="resource-project" v-model="projectKey" :disabled="pending || failed"><option value="">전체</option><option v-for="project in projects.data.value?.projects ?? []" :key="project.key" :value="project.key">{{ project.key }} · {{ project.name }}</option></select><UButton color="neutral" variant="outline" :disabled="pending" @click="retry">목록 다시 불러오기</UButton></div>
    <div v-if="pending" class="workspace-message" role="status">업무 현황을 불러오는 중입니다.</div>
    <div v-else-if="failed" class="workspace-message" role="alert"><h2>업무 현황을 불러오지 못했습니다.</h2><p>{{ isPrivate ? '로컬 Jira 연결과 전체 조회 상태를 확인하세요. Mock으로 대체하지 않습니다.' : '연결을 확인하고 다시 불러오세요.' }}</p><UButton @click="retry">다시 시도</UButton></div>
    <template v-else>
      <p class="source-note">담당자 집계 제외 설정: {{ preferences.excludedAssigneeIds.length }}명 · <NuxtLink to="/settings">설정에서 변경·해제</NuxtLink></p>
      <AssigneeExclusionNotice :issues="scoped.excludedIssues" scope="선택 프로젝트·전체 기간" />
      <section v-if="scoped.handoffIssues.length" class="data-panel" aria-label="인수인계 점검"><h2>인수인계 점검 · {{ scoped.handoffIssues.length }}건</h2><p class="source-note">집계 제외 담당자에게 남아 있는 진행 중·예정 업무입니다. 담당 변경이 필요한지 확인하세요. 실제 인수인계 완료 여부는 판단하지 않습니다.</p><ul><li v-for="issue in scoped.handoffIssues" :key="issue.key" class="issue-row"><div><strong>{{ issue.key }} · {{ issue.summary }}</strong><p>{{ formatIssueStatus(issue) }} · 현재 담당: {{ issue.assignee?.displayName }}</p></div></li></ul></section>
      <p class="source-note">조회 기준: {{ response.data.value?.dataAsOf }} · 전체 {{ summary.counts.total }}건 · 완료 {{ summary.counts.done }}건 · 상태 미분류 {{ summary.counts.unknown }}건</p>
      <div class="metric-grid" aria-label="리소스 요약">
        <div class="metric-card"><span>전체 활성 이슈</span><strong>{{ summary.activeCount }}</strong></div><div class="metric-card"><span>진행 중</span><strong>{{ summary.counts.in_progress }}</strong></div><div class="metric-card"><span>진행 예정</span><strong>{{ summary.counts.todo }}</strong></div><div class="metric-card"><span>담당자 미지정</span><strong>{{ summary.unassignedCount }}</strong><small>활성 {{ summary.unassignedActiveCount }}건</small></div><div class="metric-card"><span>업무 집중 담당자</span><strong>{{ summary.concentratedCount }}명</strong><small>활성 {{ concentrationThreshold }}건 이상</small></div>
      </div>
      <p class="source-note">집중 표시는 업무 분배 점검을 위한 건수 기준입니다. 난이도·생산성·과부하를 판정하지 않습니다. 미지정은 집중 담당자 수에서 제외합니다.</p>
      <div v-if="!summary.counts.total" class="workspace-message" role="status">선택한 프로젝트의 이슈가 없습니다.</div>
      <template v-else>
        <section class="data-panel"><h2>담당자별 업무 현황</h2><p class="source-note">이름을 누르면 근거를 확인합니다. 동명이인은 ID로 구분하며 ID는 표시하지 않습니다.</p>
          <div class="resource-table" tabindex="0" role="region" aria-label="담당자별 업무 표 가로 스크롤"><table><caption class="sr-only">담당자별 상태 건수</caption><thead><tr><th scope="col">담당자</th><th scope="col">활성</th><th scope="col">진행 중</th><th scope="col">예정</th><th scope="col">완료</th><th scope="col">미분류</th><th scope="col">전체</th></tr></thead><tbody><tr v-for="group in summary.assignees" :key="JSON.stringify(group.id)" :class="{ selected: selectedId === group.id }"><th scope="row"><button type="button" :aria-pressed="selectedId === group.id" aria-controls="resource-detail" @click="selectedId = group.id">{{ group.label }}</button><UBadge v-if="group.concentrated" color="warning" variant="subtle">집중</UBadge></th><td>{{ group.activeCount }}</td><td>{{ group.counts.in_progress }}</td><td>{{ group.counts.todo }}</td><td>{{ group.counts.done }}</td><td>{{ group.counts.unknown }}</td><td>{{ group.counts.total }}</td></tr></tbody></table></div>
        </section>
        <section class="data-panel"><h2>직무별 업무 현황</h2><p class="source-note">FE/BE는 복합 직무 하나로 집계해 중복 합산하지 않습니다.</p><div class="discipline-grid"><div v-for="group in summary.disciplines" :key="group.key ?? 'unknown'"><h3>{{ group.label }}</h3><strong>활성 {{ group.activeCount }} / 전체 {{ group.counts.total }}</strong><p>진행 중 {{ group.counts.in_progress }} · 예정 {{ group.counts.todo }}<br>완료 {{ group.counts.done }} · 미분류 {{ group.counts.unknown }}</p></div></div></section>
        <section id="resource-detail" class="data-panel" aria-live="polite"><template v-if="selected"><h2>{{ selected.label }} · 근거 이슈 {{ selected.issues.length }}건</h2><ul><li v-for="issue in selected.issues" :key="issue.key" class="issue-row"><div><span class="issue-key">{{ issue.key }} · {{ issue.project.key }}</span><h3>{{ issue.summary }}</h3><p>{{ formatIssueStatus(issue) }} · 담당: {{ selected.label }}</p><p>직무: <IssueDiscipline :issue="issue" /> · 기한: {{ issue.dueDate ?? '미지정' }} · 수정: {{ issue.updatedAt }}</p></div></li></ul></template><p v-else>담당자 또는 담당자 미지정 행의 이름을 선택해 근거 이슈를 확인하세요.</p></section>
      </template>
    </template>
  </div>
</template>
<style scoped>
.resource-page > .data-panel { margin: 18px 0; }
.resource-table { overflow-x: auto; }
table { width: 100%; min-width: 650px; border-collapse: collapse; font-size: 13px; }
th, td { padding: 14px 10px; text-align: left; border-bottom: 1px solid var(--workspace-border-subtle); }
th button { color: var(--workspace-primary); text-decoration: underline; min-height: 44px; margin-right: 8px; cursor: pointer; }
tr.selected { background: var(--workspace-active-bg); }
.discipline-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 16px; margin-top: 16px; }
.discipline-grid h3 { font-weight: 700; margin-bottom: 8px; }
.discipline-grid p, .metric-card small { color: var(--workspace-muted); font-size: 12px; line-height: 1.8; }
.resource-page p { overflow-wrap: anywhere; }
</style>
