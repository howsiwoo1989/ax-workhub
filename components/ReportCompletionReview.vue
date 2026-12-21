<script setup lang="ts">
import { formatReportTime, type WeeklyReport } from '~/shared/reports'
import { formatIssueStatus } from '~/shared/issues'
const props = defineProps<{ report: WeeklyReport; busy: boolean; stale: boolean; appliedKeys: string[]; message: string }>()
const emit = defineEmits<{ apply: [keys: string[]] }>()
const selected = ref<string[]>([])
const review = computed(() => props.report.completionReview)
const selectable = computed(() => ['ready', 'partial'].includes(review.value.state))
const disabled = computed(() => props.busy || props.stale)
const periods = [{ key: 'previous', label: '전주' }, { key: 'current', label: '금주' }] as const
const total = computed(() => review.value.candidates.previous.length + review.value.candidates.current.length)
watch(() => props.report, () => { selected.value = [] })
function apply() {
  if (disabled.value || !selected.value.length) return
  emit('apply', [...selected.value])
  selected.value = []
}
</script>
<template>
  <section class="data-panel completion-review" aria-labelledby="completion-review-title">
    <h2 id="completion-review-title">기한 본문에서 빠진 완료 업무 검토</h2>
    <p>선택 기간의 최종 완료 전환 이력이 있고 현재도 완료 상태이며, 전주·금주 기한 본문 어디에도 없는 업무만 확인합니다. 마지막 수정일을 완료일로 대신 사용하지 않습니다.</p>
    <p v-if="review.state === 'unavailable'" role="status">완료 이력 미조회: 아직 완료 실적을 확인하지 않았습니다. 후보 0건이라는 뜻이 아닙니다. Jira 완료 이력이 연결되지 않았습니다. 기존 기한 보고서는 그대로 사용할 수 있습니다.</p>
    <p v-else-if="review.state === 'failed'" role="alert">완료 이력의 형식이나 기준 시각을 확인하지 못했습니다. 완료 실적 없음으로 판단하지 않습니다. 기존 기한 보고서는 유지되며 완료 후보 반영은 제한됩니다.</p>
    <template v-else>
      <p>이력 기준 시각: {{ formatReportTime(review.dataAsOf!) }} (한국 시간). 이후 변경은 포함하지 않습니다. 현재 Mock 화면의 이력은 합성 예시입니다.</p>
      <p v-if="review.state === 'partial'" role="status">완료 이력 {{ review.uncheckedIssueKeys.length }}건은 미조회·불완전하거나 상태와 일치하지 않아 후보에서 확정하지 않았습니다. 확인된 후보만 표시하므로 전체 완료 실적이 아닙니다.</p>
      <details v-if="review.uncheckedIssueKeys.length"><summary>확인하지 못한 이슈 키</summary><p>{{ review.uncheckedIssueKeys.join(', ') }}</p></details>
      <p v-if="!total">조회 기준 시각까지 확인한 이력에서 조건에 맞는 추가 후보가 없습니다. 실제 수행한 업무가 없다는 뜻은 아닙니다.</p>
      <p v-else>확인된 추가 후보 {{ total }}건. 이미 기한 본문에 있는 이슈는 중복 제안하지 않습니다. 재오픈된 현재 미완료 업무는 제외하며, 여러 차례 완료된 업무는 최종 완료 전환만 사용합니다.</p>
      <fieldset v-if="total" :disabled="disabled || !selectable">
        <legend>근거를 확인한 완료 업무 선택</legend>
        <div v-for="period in periods" :key="period.key">
          <template v-if="review.candidates[period.key].length">
            <h3>{{ period.label }} 완료 확인 · {{ report.periods[period.key].startDate }} ~ {{ report.periods[period.key].endDate }}</h3>
            <ul><li v-for="candidate in review.candidates[period.key]" :key="candidate.issue.key">
              <label><input v-model="selected" type="checkbox" :value="candidate.issue.key" :disabled="appliedKeys.includes(candidate.issue.key)"><strong>{{ candidate.issue.key }} · {{ candidate.issue.summary }}</strong><span v-if="appliedKeys.includes(candidate.issue.key)"> · 반영됨</span></label>
              <p>완료 전환: {{ formatReportTime(candidate.completedAt) }} (한국 시간) · 이력 ID: {{ candidate.transitionId }}</p>
              <p>상태: {{ formatIssueStatus(candidate.issue) }} · 현재 담당: {{ candidate.issue.assignee?.displayName ?? '미지정' }} · 기한: {{ candidate.issue.dueDate ?? '미지정·미수신' }}</p>
            </li></ul>
          </template>
        </div>
      </fieldset>
      <UButton v-if="total" :disabled="disabled || !selected.length" @click="apply">선택 업무 본문에 반영</UButton>
      <p>선택한 업무는 별도 ‘사용자 확인 완료 업무’ 영역에 추가하며 기한 본문·집계·원본은 바꾸지 않습니다. 현재 담당자는 완료 행위자가 아닙니다. 반영한 본문은 직접 수정하고 세 가지 방식으로 복사할 수 있습니다.</p>
      <p v-if="appliedKeys.length">추가 반영 근거: {{ appliedKeys.join(', ') }}. 직접 편집한 내용을 자동 분석하지 않으므로 반영 후 삭제한 내용은 편집기에서 직접 복원하세요. 재생성하면 선택·반영 기록을 초기화합니다.</p>
    </template>
    <p v-if="busy" role="status">보고서 생성 중에는 완료 후보를 반영할 수 없습니다.</p>
    <p v-else-if="stale" role="status">조건이 바뀌었습니다. 보고서를 다시 생성한 뒤 완료 후보를 확인해 주세요.</p>
    <p role="status" aria-live="polite">{{ message }}</p>
  </section>
</template>
<style scoped>
.completion-review { overflow-wrap: anywhere; }
.completion-review p, .completion-review h3 { margin-top: .75rem; }
.completion-review fieldset { border: 0; padding: 0; margin: 1rem 0; min-width: 0; }
.completion-review legend { font-weight: 700; }
.completion-review li { margin-top: .75rem; }
.completion-review label { cursor: pointer; }
.completion-review input { margin-right: .5rem; }
</style>
