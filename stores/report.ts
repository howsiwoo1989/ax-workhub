import { cloneToTable, defaultToMonth, emptyToTable } from '~/shared/to-table'
import { defaultWeeklyPeriods, type WeeklyReport } from '~/shared/reports'

export const useReportStore = defineStore('report', () => {
  const request = ref(defaultWeeklyPeriods())
  const report = ref<WeeklyReport | null>(null)
  const markdown = ref('')
  const generatedRequest = ref('')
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
    markdown.value = value.markdown
    table.value = cloneToTable(template.value)
    remarks.value = ''
    original.value = snapshot()
    generatedRequest.value = JSON.stringify(request)
  }
  function clearPrivateData() {
    request.value = defaultWeeklyPeriods(); report.value = null; markdown.value = ''; generatedRequest.value = ''
    // 사용자가 저장·편집한 기본 양식은 Jira 연결 수명과 분리합니다.
    table.value = emptyToTable(); remarks.value = ''; original.value = ''; month.value = defaultToMonth()
  }
  return { template, templateLoaded, table, month, remarks, request, report, markdown, generatedRequest, dirty, accept, clearPrivateData }
})
