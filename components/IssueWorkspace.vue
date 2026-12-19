<script setup lang="ts">
import { projectsResponseSchema, issuesResponseSchema, dashboardResponseSchema, statuses, statusLabels } from '~/shared/issues'
const props = defineProps<{ dashboard?: boolean }>()
useHead({ title: `${props.dashboard ? '대시보드' : '프로젝트'} · AX WorkHub` })
const filters = useIssuesStore()
const { isPrivate } = await useWorkspaceMode()
const query = computed(() => filters.projectKey ? { projectKey: filters.projectKey } : {})
const projects = await useFetch('/api/projects', { transform: v => projectsResponseSchema.parse(v) })
const issues = await useFetch('/api/issues', { query, transform: v => issuesResponseSchema.parse(v) })
const summary = await useFetch('/api/dashboard', { query, transform: v => dashboardResponseSchema.parse(v) })
const pending = computed(() => [projects.status.value, issues.status.value, summary.status.value].includes('pending'))
const failed = computed(() => Boolean(projects.error.value || issues.error.value || summary.error.value))
const refreshing = ref(false)
const refreshBusy = computed(() => pending.value || refreshing.value)
async function retry() {
  if (refreshBusy.value) return
  refreshing.value = true
  try { await Promise.all([projects.refresh(), issues.refresh(), summary.refresh()]) }
  finally { refreshing.value = false }
}
const formatDate = (v: string) => new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(v))
</script>
<template>
  <div class="page-content">
    <div class="page-heading"><div><p class="eyebrow">{{ dashboard ? 'Dashboard' : 'Projects' }}</p><h1>{{ dashboard ? '대시보드' : '프로젝트' }}</h1><p class="page-description">프로젝트별 업무 현황을 확인하세요. {{ isPrivate ? '전체 조회한 실제 Jira 데이터를 표시합니다.' : '현재는 가상 Mock 데이터를 표시합니다.' }}</p></div><UBadge color="neutral" variant="subtle">{{ isPrivate ? '로컬 Jira' : 'Mock 데이터' }}</UBadge></div>
    <div class="filter-bar"><label for="project-filter">프로젝트</label><select id="project-filter" v-model="filters.projectKey"><option value="">전체 프로젝트</option><option v-for="p in projects.data.value?.projects ?? []" :key="p.key" :value="p.key">{{ p.name }}</option></select><UButton class="refresh-button" color="neutral" variant="outline" :disabled="refreshBusy" :loading="refreshBusy" :aria-busy="refreshBusy" @click="retry">{{ refreshBusy ? '새로고침 중' : '새로고침' }}</UButton></div>
    <section v-if="pending" class="workspace-message" role="status" aria-live="polite">업무 데이터를 불러오는 중입니다.</section>
    <section v-else-if="failed" class="workspace-message" role="alert"><h2>업무 데이터를 불러오지 못했습니다.</h2><p>{{ isPrivate ? '상단에서 Jira 연결과 전체 조회를 완료해 주세요. 연결 만료·조회 실패 시 다시 연결하고 조회해 주세요.' : '잠시 후 다시 시도해 주세요.' }}</p><UButton @click="retry">다시 시도</UButton></section>
    <template v-else-if="issues.data.value && summary.data.value">
      <p class="source-note">데이터 기준: {{ formatDate(issues.data.value.dataAsOf) }} (한국 시간) · 전체 데이터 중 중복 {{ issues.data.value.duplicateCount }}건 제거</p>
      <section class="metric-grid" aria-label="업무 상태별 건수"><div class="metric-card"><span>전체 업무</span><strong data-testid="total-count">{{ summary.data.value.counts.total }}</strong></div><div v-for="s in statuses" :key="s" class="metric-card"><span>{{ statusLabels[s] }}</span><strong :data-testid="`count-${s}`">{{ summary.data.value.counts[s] }}</strong></div></section>
      <section v-if="!issues.data.value.issues.length" class="workspace-message" role="status"><h2>등록된 업무가 없습니다.</h2><p>다른 프로젝트를 선택해 보세요.</p></section>
      <template v-else>
        <section v-if="dashboard" class="dashboard-panels"><div class="data-panel"><h2>상태별 업무 분포</h2><StatusDistribution :counts="summary.data.value.counts" /><ul class="chart-legend"><li v-for="s in statuses" :key="s" :data-status="s">{{ statusLabels[s] }} {{ summary.data.value.counts[s] }}건</li></ul></div><div class="data-panel"><h2>프로젝트별 현황</h2><ul class="project-summary"><li v-for="row in summary.data.value.projects" :key="row.project.key"><strong>{{ row.project.name }}</strong><span>전체 {{ row.counts.total }} · 예정 {{ row.counts.todo }} · 진행 {{ row.counts.in_progress }} · 완료 {{ row.counts.done }} · 미분류 {{ row.counts.unknown }}</span></li></ul><p class="source-note">업무 건수는 개인 생산성이나 가용 인력을 의미하지 않습니다.</p></div></section>
        <section class="data-panel"><h2>업무 목록 <span class="source-note">{{ issues.data.value.issues.length }}건</span></h2><ul class="issue-list"><li v-for="issue in issues.data.value.issues" :key="issue.key" class="issue-row" data-testid="issue-row"><div><span class="issue-key">{{ issue.project.name }} · {{ issue.key }}</span><h3>{{ issue.summary }}</h3><p>담당: {{ issue.assignee?.displayName ?? '미지정' }} · <IssueDiscipline :issue="issue" /></p></div><div class="issue-meta"><span class="issue-status" :data-status="issue.status">{{ statusLabels[issue.status] }}</span><small v-if="issue.status === 'unknown'">원본 상태: {{ issue.sourceStatus }}</small><small>기한: {{ issue.dueDate ?? '미지정' }}</small><time :datetime="issue.updatedAt">{{ formatDate(issue.updatedAt) }}</time></div></li></ul></section>
      </template>
    </template>
    <p class="data-notice">{{ isPrivate ? '로컬 Jira 읽기 전용 · 메모리 처리 · AI 호출 없음' : '외부 서비스 미연결 · 가상 업무 데이터 · AI 호출 없음' }}</p>
  </div>
</template>
