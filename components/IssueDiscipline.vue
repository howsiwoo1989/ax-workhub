<script setup lang="ts">
import { formatDiscipline, disciplineMappingNotes, type Issue } from '~/shared/issues'
defineProps<{ issue: Pick<Issue, 'discipline' | 'disciplineMapping'> }>()
</script>
<template>
  <span>{{ formatDiscipline(issue.discipline) }}<small v-if="issue.disciplineMapping && issue.disciplineMapping !== 'mapped'" class="discipline-note"> · {{ disciplineMappingNotes[issue.disciplineMapping] }}</small></span>
</template>
<style scoped>
.discipline-note { overflow-wrap: anywhere; }
</style>
