<script setup lang="ts">
import { emptyToTable, totalTo, toTableSchema, toTableValidationMessages, type ToTable } from '~/shared/to-table'
const model = defineModel<ToTable>({ required: true })
defineProps<{ label: string; disabled?: boolean }>()
const validation = computed(() => toTableSchema.safeParse(model.value))
const errors = computed(() => toTableValidationMessages(model.value))
const errorId = `${useId()}-to-errors`
function invalid(path: string) { return !validation.value.success && validation.value.error.issues.some(issue => issue.path.join('.') === path) }
</script>
<template>
  <fieldset :disabled="disabled" class="to-editor">
    <legend>{{ label }}</legend>
    <p class="source-note">표 제목과 모든 행의 항목은 필수입니다. TO가 0이면 0을 입력하세요.</p>
    <label>표 제목<input v-model="model.title" maxlength="200" required :aria-label="`${label} 표 제목`" :aria-invalid="invalid('title')" :aria-describedby="errors.length ? errorId : undefined"></label>
    <div v-for="(row, index) in model.rows" :key="index" class="to-row">
      <span>{{ index + 1 }}행</span>
      <label>구분<input v-model="row.group" maxlength="200" required :aria-invalid="invalid(`rows.${index}.group`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 구분`"></label>
      <label>직무/등급/역할<input v-model="row.role" maxlength="500" required :aria-invalid="invalid(`rows.${index}.role`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 역할`"></label>
      <label>업무 내용<textarea v-model="row.duties" maxlength="2000" required :aria-invalid="invalid(`rows.${index}.duties`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 업무 내용`" /></label>
      <label>TO<input v-model="row.to" inputmode="decimal" required :aria-invalid="invalid(`rows.${index}.to`)" :aria-describedby="errors.length ? errorId : undefined" :aria-label="`${label} ${index + 1}행 TO`"></label>
      <UButton type="button" color="neutral" variant="outline" :aria-label="`${label} ${index + 1}행 삭제`" @click="() => { model.rows.splice(index, 1) }">삭제</UButton>
    </div>
    <ul v-if="errors.length" :id="errorId" role="alert" class="report-error"><li v-for="(message, index) in errors" :key="index">{{ message }}</li></ul>
    <p>총합: {{ totalTo(model.rows.map(row => row.to)) }} · 같은 구분은 한 그룹으로 표시합니다.</p>
    <UButton type="button" color="neutral" variant="outline" :disabled="model.rows.length >= 200" @click="() => { model.rows.push(emptyToTable().rows[0]!) }">행 추가</UButton>
  </fieldset>
</template>
