<script setup lang="ts">
import { Chart, DoughnutController, ArcElement, Tooltip } from 'chart.js'
import { statuses, statusLabels, type countsSchema } from '~/shared/issues'
import type { z } from 'zod'
Chart.register(DoughnutController, ArcElement, Tooltip)
const props = defineProps<{ counts: z.infer<typeof countsSchema> }>()
const emit = defineEmits<{ ready: []; error: [] }>()
const canvas = ref<HTMLCanvasElement>()
let chart: Chart<'doughnut'> | undefined
function render() {
  chart?.destroy()
  chart = undefined
  if (!canvas.value) return
  try {
    chart = new Chart(canvas.value, { type: 'doughnut', data: { labels: statuses.map(s => statusLabels[s]), datasets: [{ data: statuses.map(s => props.counts[s]), backgroundColor: ['muted', 'info', 'success', 'warning'].map(token => getComputedStyle(canvas.value!).getPropertyValue(`--workspace-${token}`).trim()), borderWidth: 2 }] }, options: { responsive: true, maintainAspectRatio: false, animation: false } })
    emit('ready')
  } catch {
    // 초기화 실패가 로딩 표시를 영구 유지하거나 텍스트 건수를 가리지 않게 합니다.
    Chart.getChart(canvas.value)?.destroy()
    chart = undefined
    emit('error')
  }
}
// Nuxt의 클라이언트 전용 컴포넌트는 hydration 후 canvas 참조가 준비될 수 있습니다.
// 마운트 훅만 보지 않고 실제 DOM 참조와 데이터가 준비된 뒤 생성합니다.
watch([canvas, () => props.counts], render, { deep: true, flush: 'post' })
onBeforeUnmount(() => chart?.destroy())
</script>
<template><div class="status-chart"><canvas ref="canvas" role="img" :aria-label="`업무 상태 차트: ${statuses.map(s => `${statusLabels[s]} ${counts[s]}건`).join(', ')}`" /></div></template>
