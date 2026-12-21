<script setup lang="ts">
import { formatReportTime, type WeeklyReport } from '~/shared/reports'
import { formatIssueStatus } from '~/shared/issues'
const props = defineProps<{ report: WeeklyReport }>()
const search = ref('')
const exclusionGroups = computed(() => {
  const query = search.value.trim().toLowerCase()
  return [
    { key: 'undated', label: '기한 미지정·미수신', reason: '기한이 없어 전주·금주를 결정할 수 없습니다.', issues: props.report.undatedIssues },
    { key: 'outside', label: '전주·금주 양쪽 기간 밖', reason: '기한이 선택한 두 기간에 포함되지 않습니다. 두 기간 사이의 공백 날짜도 제외됩니다.', issues: props.report.periodExcludedIssues },
  ].map(group => ({ ...group, total: group.issues.length, issues: group.issues.filter(issue => !query || [issue.key, issue.summary, issue.assignee?.displayName ?? '미지정', formatIssueStatus(issue), issue.dueDate ?? '미지정'].some(value => value.toLowerCase().includes(query))) }))
})
const matchingCount = computed(() => exclusionGroups.value.reduce((count, group) => count + group.issues.length, 0))
const periods = [{ key: 'previous', label: '전주' }, { key: 'current', label: '금주' }] as const
</script>
<template>
  <section class="data-panel report-diagnostics" aria-labelledby="period-diagnostic-title">
    <h2 id="period-diagnostic-title">기간 포함·제외 확인</h2>
    <p>Jira 기한을 선택한 시작일·종료일에 포함해 비교합니다. 마지막 수정일·스프린트·실제 완료일로 분류하지 않습니다.</p>
    <p>조회 기준 시각: {{ formatReportTime(report.dataAsOf) }} (한국 시간). 그 뒤의 Jira 변경은 전체 재조회 후 반영됩니다.</p>
    <p>생성 당시 선택 프로젝트 업무 {{ report.diagnostics.selectedIssueCount }}건 · 프로젝트 조건으로 제외 {{ report.projectExcludedCount }}건.</p>
    <p v-if="report.diagnostics.earliestDueDate && report.diagnostics.latestDueDate">선택 프로젝트 업무의 기한 범위: {{ report.diagnostics.earliestDueDate }} ~ {{ report.diagnostics.latestDueDate }}.</p>
    <p v-else>선택 프로젝트에 기한이 설정된 업무가 없습니다. 프로젝트 조건과 기한 미지정 근거를 확인하세요.</p>
    <div v-for="period in periods" :key="period.key" :data-testid="`diagnostic-${period.key}`">
      <h3>{{ period.label }} · {{ report.periods[period.key].startDate }} ~ {{ report.periods[period.key].endDate }}</h3>
      <p>포함 {{ report.sourceIssueKeys[period.key].length }}건 · 기한이 이 기간 이전 {{ report.diagnostics[period.key].beforeCount }}건 · 이 기간 이후 {{ report.diagnostics[period.key].afterCount }}건 · 기한 미지정 {{ report.undatedIssues.length }}건.</p>
      <p v-if="!report.sourceIssueKeys[period.key].length">현재 조회 결과에 이 기간으로 기한이 설정된 업무가 없다는 뜻이며, 실제 수행한 업무나 계획이 없다는 뜻은 아닙니다.</p>
      <p v-if="report.diagnostics[period.key].snapshotBeforeStart" role="status">조회 기준 시각 이후의 기간입니다. 이미 등록된 기한 업무도 포함하며 이후 기한 변경은 전체 재조회 후 반영됩니다.</p>
    </div>
    <p>기간별 이전·이후 건수에는 다른 보고 기간에 포함된 업무가 포함될 수 있습니다. 기한이 전주·금주 양쪽 기간 밖인 {{ report.periodExcludedCount }}건은 기간 본문에서 제외했습니다. 기한 미지정 {{ report.undatedIssues.length }}건은 보고서와 복사 결과에서 숨깁니다. 아래 근거는 작성 화면에서만 확인합니다.</p>
    <section aria-labelledby="excluded-review-title" class="excluded-review">
      <h3 id="excluded-review-title">보고서에서 제외된 업무 확인</h3>
      <p>선택 프로젝트에서 기한 미지정·미수신 {{ report.undatedIssues.length }}건, 양쪽 기간 밖 {{ report.periodExcludedCount }}건을 본문에 넣지 않았습니다. 이슈 키로 다른 목록과 대조하고 필요한 기한 수정을 Jira에서 한 뒤 전체 재조회·재생성하세요.</p>
      <p>현재 조회된 선택 프로젝트만 확인합니다. 프로젝트 조건으로 제외되거나 원본 조회에 없는 업무는 아래 검색 대상이 아닙니다. 미수신과 실제 미지정은 구분할 수 없어 날짜를 추측하지 않습니다.</p>
      <label for="excluded-issue-search">제외 업무 검색<input id="excluded-issue-search" v-model="search" type="search" placeholder="이슈 키·제목·담당자·상태·기한" aria-describedby="excluded-search-result"></label>
      <p id="excluded-search-result" role="status" aria-live="polite">검색 결과 {{ matchingCount }}건 / 제외 업무 {{ report.undatedIssues.length + report.periodExcludedCount }}건. 검색은 본문과 집계 건수를 바꾸지 않습니다.</p>
      <p v-if="!report.undatedIssues.length && !report.periodExcludedCount">이 조건에서 기한 사유로 제외된 업무가 없습니다. 실제 수행 업무 전체가 포함됐음을 보장하는 것은 아닙니다.</p>
      <p v-else-if="!matchingCount">검색 조건에 맞는 제외 업무가 없습니다. 검색어를 지워 전체 제외 목록을 확인하세요.</p>
      <details v-for="group in exclusionGroups" :key="group.key" open :data-testid="`excluded-${group.key}`">
        <summary>{{ group.label }} · {{ group.issues.length }}건 / 전체 {{ group.total }}건</summary>
        <p>제외 사유: {{ group.reason }}</p>
        <ul v-if="group.issues.length" class="excluded-issues" tabindex="0" :aria-label="`${group.label} 업무 목록`"><li v-for="issue in group.issues" :key="issue.key"><strong>{{ issue.key }} · {{ issue.summary }}</strong><p>상태: {{ formatIssueStatus(issue) }} · 담당: {{ issue.assignee?.displayName ?? '미지정' }}</p><p>{{ issue.project.name }} · 기한: {{ issue.dueDate ?? '미지정·미수신' }} · 마지막 수정: {{ formatReportTime(issue.updatedAt) }} (한국 시간)</p></li></ul>
        <p v-else>표시할 업무가 없습니다.</p>
      </details>
    </section>
    <p class="source-note">이 진단은 생성 당시 조건·조회 결과 기준입니다. 기간을 바꾸거나 Jira를 수정했다면 재조회·재생성 여부를 확인하세요. 집계 기준과 건수 안내는 복사되는 보고서에도 포함됩니다.</p>
  </section>
</template>
<style scoped>
.report-diagnostics { overflow-wrap: anywhere; }
.report-diagnostics p, .report-diagnostics h3 { margin-top: .75rem; }
.report-diagnostics summary { cursor: pointer; margin-top: .75rem; }
.report-diagnostics li { margin-top: .75rem; }
.excluded-review { margin-top: 1rem; padding-top: 1rem; border-top: 1px solid var(--ui-border); }
.excluded-review label { display: grid; gap: .5rem; margin-top: .75rem; }
.excluded-review input { width: 100%; min-width: 0; padding: .65rem; border: 1px solid var(--ui-border); border-radius: .5rem; background: var(--ui-bg); color: var(--ui-text); }
.excluded-issues { max-height: 24rem; overflow-y: auto; }
</style>
