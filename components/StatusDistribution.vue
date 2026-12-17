<script setup lang="ts">
import type { z } from 'zod'
import type { countsSchema } from '~/shared/issues'

defineProps<{ counts: z.infer<typeof countsSchema> }>()
const ready = ref(false)
const failed = ref(false)
function onReady() { ready.value = true; failed.value = false }
function onError() { ready.value = false; failed.value = true }
</script>

<template>
  <div class="status-chart-frame" :aria-busy="!ready && !failed">
    <div :aria-hidden="!ready || failed">
      <ClientOnly><StatusChart :counts="counts" @ready="onReady" @error="onError" /></ClientOnly>
    </div>
    <div v-if="!ready && !failed" class="chart-loading" role="status" aria-live="polite" data-testid="chart-loading">
      <span class="chart-skeleton" aria-hidden="true" />
      <span>업무 분포를 불러오는 중입니다.</span>
    </div>
    <p v-if="failed" class="chart-loading" role="status">차트를 표시하지 못했습니다. 아래 상태별 건수를 확인해 주세요.</p>
  </div>
</template>
