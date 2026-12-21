import { cloneToTable, defaultToMonth, emptyToTable } from '~/shared/to-table'
import { defaultWeeklyPeriods, type WeeklyReport } from '~/shared/reports'
import { appendCompletionCandidates } from '~/shared/completion-additions'

export const useReportStore = defineStore('report', () => {
  const request = ref(defaultWeeklyPeriods())
  const defaultsApplied = ref(false)
  const report = ref<WeeklyReport | null>(null)
  const markdown = ref('')
  const generatedRequest = ref('')
  const completionAdditions = ref<string[]>([])
  const template = ref(emptyToTable())
  const templateLoaded = ref(false)
  const table = ref(emptyToTable())
  const month = ref(defaultToMonth())
  const remarks = ref('')
  const original = ref('')
  const snapshot = () => JSON.stringify([markdown.value, table.value, month.value, remarks.value])
  const dirty = computed(() => Boolean(report.value && snapshot() !== original.value))
  function accept(value: WeeklyReport, request: unknown) {
    report.value = value
    completionAdditions.value = []
    markdown.value = value.markdown
    table.value = cloneToTable(template.value)
    remarks.value = ''
    original.value = snapshot()
    generatedRequest.value = JSON.stringify(request)
  }
  function clearPrivateData() {
    defaultsApplied.value = false
    completionAdditions.value = []
    request.value = defaultWeeklyPeriods(); report.value = null; markdown.value = ''; generatedRequest.value = ''
    // 사용자가 저장·편집한 기본 양식은 Jira 연결 수명과 분리합니다.
    table.value = emptyToTable(); remarks.value = ''; original.value = ''; month.value = defaultToMonth()
  }
  function addCompletions(keys: string[]) {
    if (!report.value || generatedRequest.value !== JSON.stringify(request.value)) throw new Error('조건이 바뀌었습니다. 보고서를 다시 생성한 뒤 완료 후보를 확인해 주세요.')
    const result = appendCompletionCandidates(markdown.value, report.value, keys, completionAdditions.value)
    markdown.value = result.markdown
    completionAdditions.value = result.appliedKeys
  }
  return { defaultsApplied, template, templateLoaded, table, month, remarks, request, report, markdown, generatedRequest, completionAdditions, dirty, accept, clearPrivateData, addCompletions }
})
