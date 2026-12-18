<script setup lang="ts">
import { emptyToTable, totalTo, toTableSchema, toTableValidationMessages, type ToTable } from '~/shared/to-table'
const model = defineModel<ToTable>({ required: true })
defineProps<{ label: string; disabled?: boolean }>()
const validation = computed(() => toTableSchema.safeParse(model.value))
const errors = computed(() => toTableValidationMessages(model.value))
const errorId = `${useId()}-to-errors`
const editorElement = ref<HTMLFieldSetElement>()
const rowMessage = ref('')
async function duplicateRow(index: number) {
  const row = model.value.rows[index]
  if (!row || model.value.rows.length >= 200) return
  model.value.rows.splice(index + 1, 0, { ...row })
  rowMessage.value = `${index + 1}행을 복제해 ${index + 2}행에 추가했습니다. 복제한 행을 수정해도 원래 행은 바뀌지 않습니다.`
  await nextTick()
  editorElement.value?.querySelectorAll('.to-row')[index + 1]?.querySelector('input')?.focus()
}
function invalid(path: string) { return !validation.value.success && validation.value.error.issues.some(issue => issue.path.join('.') === path) }
</script>
<template>
  <fieldset ref="editorElement" :disabled="disabled" class="to-editor">
    <legend>{{ label }}</legend>
    <p class="source-note">표 제목과 모든 행의 항목은 필수입니다. TO가 0이면 0을 입력하세요.</p>
    <label>표 제목<input v-model="model.title" maxlength="200" required :aria-label="`${label} 표 제목`" :aria-invalid="invalid('title')" :aria-describedby="errors.length ? errorId : undefined"></label>
    <div v-for="(row, index) in model.rows" :key="index" class="to-row">
      <span>{{ index + 1 }}행</span>
      <label>구분<input v-model="row.group" maxlength="200" required :aria-invalid="invalid(`rows.${index}.group`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 구분`"></label>
      <label>직무/등급/역할<input v-model="row.role" maxlength="500" required :aria-invalid="invalid(`rows.${index}.role`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 역할`"></label>
      <label>업무 내용<textarea v-model="row.duties" maxlength="2000" required :aria-invalid="invalid(`rows.${index}.duties`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 업무 내용`" /></label>
      <label>TO<input v-model="row.to" inputmode="decimal" required :aria-invalid="invalid(`rows.${index}.to`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 TO`"></label>
      <div class="to-row-actions">
        <UButton type="button" color="neutral" variant="outline" :disabled="model.rows.length >= 200" :aria-label="`${label} ${index + 1}행 복제`" @click="duplicateRow(index)">복제</UButton>
        <UButton type="button" color="neutral" variant="outline" :aria-label="`${label} ${index + 1}행 삭제`" @click="() => { model.rows.splice(index, 1); rowMessage = `${index + 1}행을 삭제했습니다.` }">삭제</UButton>
      </div>
    </div>
    <ul v-if="errors.length" :id="errorId" role="alert" class="report-error"><li v-for="(message, index) in errors" :key="index">{{ message }}</li></ul>
    <p>총합: {{ totalTo(model.rows.map(row => row.to)) }} · 같은 구분은 한 그룹으로 표시합니다.</p>
    <p role="status" aria-live="polite">{{ rowMessage }}</p>
    <p v-if="model.rows.length >= 200" class="source-note">최대 200행까지 사용할 수 있습니다. 행 추가·복제를 하려면 기존 행을 삭제하세요.</p>
    <UButton type="button" color="neutral" variant="outline" :disabled="model.rows.length >= 200" @click="() => { model.rows.push(emptyToTable().rows[0]!) }">행 추가</UButton>
  </fieldset>
</template>
<style scoped>
.to-row-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
</style>
