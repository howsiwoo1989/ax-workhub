<script setup lang="ts">
import { formatReportTime, type WeeklyReport } from '~/shared/reports'
defineProps<{ report: WeeklyReport }>()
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
    <details v-if="report.periodExcludedIssues.length">
      <summary>양쪽 기간 밖 업무와 기한 확인 · {{ report.periodExcludedIssues.length }}건</summary>
      <ul><li v-for="issue in report.periodExcludedIssues" :key="issue.key"><strong>{{ issue.key }} · {{ issue.summary }}</strong><p>{{ issue.project.name }} · 기한: <time :datetime="issue.dueDate">{{ issue.dueDate }}</time> · 마지막 수정: {{ formatReportTime(issue.updatedAt) }} (한국 시간)</p></li></ul>
    </details>
    <details v-if="report.undatedIssues.length"><summary>기한 미지정 근거 · {{ report.undatedIssues.length }}건</summary><ul><li v-for="issue in report.undatedIssues" :key="issue.key">{{ issue.key }} · {{ issue.summary }}</li></ul></details>
    <p class="source-note">이 진단은 생성 당시 조건·조회 결과 기준입니다. 기간을 바꾸거나 Jira를 수정했다면 재조회·재생성 여부를 확인하세요. 집계 기준과 건수 안내는 복사되는 보고서에도 포함됩니다.</p>
  </section>
</template>
<style scoped>
.report-diagnostics { overflow-wrap: anywhere; }
.report-diagnostics p, .report-diagnostics h3 { margin-top: .75rem; }
.report-diagnostics summary { cursor: pointer; margin-top: .75rem; }
.report-diagnostics li { margin-top: .75rem; }
</style>
