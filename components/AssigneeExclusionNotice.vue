<script setup lang="ts">
import { formatIssueStatus, type Issue } from '~/shared/issues'
defineProps<{ issues: Issue[]; scope: string }>()
</script>
<template>
  <details v-if="issues.length" class="data-panel exclusion-notice"><summary>담당자 설정으로 제외된 이슈 {{ issues.length }}건 · {{ scope }}</summary><p>사용자가 집계 제외로 지정한 담당자의 이슈입니다. 퇴사 여부를 자동 판정하지 않으며 원본 기록은 변경하지 않습니다. 설정에서 제외를 해제하면 다시 포함할 수 있습니다.</p><ul><li v-for="issue in issues" :key="issue.key"><strong>{{ issue.key }} · {{ issue.summary }}</strong><p>{{ formatIssueStatus(issue) }} · 담당: {{ issue.assignee?.displayName ?? '미지정' }} · 기한: {{ issue.dueDate ?? '미지정' }}</p></li></ul></details>
</template>
<style scoped>
.exclusion-notice { margin: 16px 0; overflow-wrap: anywhere; }
summary { cursor: pointer; font-weight: 650; min-height: 44px; }
p { margin: 10px 0; color: var(--workspace-muted); font-size: 12px; line-height: 1.8; }
li { border-top: 1px solid var(--workspace-border-subtle); padding: 12px 0; }
</style>
