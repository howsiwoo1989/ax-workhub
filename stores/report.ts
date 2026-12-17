import { cloneToTable, defaultToMonth, emptyToTable } from '~/shared/to-table'
import { defaultWeeklyPeriods, type WeeklyReport } from '~/shared/reports'

export const useReportStore = defineStore('report', () => {
  const request = ref(defaultWeeklyPeriods())
  const report = ref<WeeklyReport | null>(null)
  const markdown = ref('')
  const generatedRequest = ref('')
  const template = ref(emptyToTable())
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
  return { template, table, month, remarks, request, report, markdown, generatedRequest, dirty, accept }
})
