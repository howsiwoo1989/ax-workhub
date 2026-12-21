<script setup lang="ts">
import { projectsResponseSchema, issuesResponseSchema } from '~/shared/issues'
import { assigneeOptions } from '~/shared/assignee-scope'
import { defaultPreferences, type Preferences } from '~/shared/preferences'
useHead({ title: '설정 · AX WorkHub' })
const preferences = usePreferences()
const { isPrivate, source } = await useWorkspaceMode()
const projects = await useFetch('/api/projects', { transform: value => projectsResponseSchema.parse(value) })
const issues = await useFetch('/api/issues', { transform: value => issuesResponseSchema.parse(value) })
const owners = computed(() => assigneeOptions(issues.data.value?.issues ?? []))
const excludedDraft = ref([...preferences.excludedAssigneeIds])
watch(() => preferences.exclusionsSource, () => { excludedDraft.value = [...preferences.excludedAssigneeIds] }, { immediate: true })
const missingOwners = computed(() => excludedDraft.value.filter(id => !owners.value.some(owner => owner.id === id)).length)
function applyExclusions() {
  preferences.setExcludedAssignees(excludedDraft.value)
}
function clearExclusions() { excludedDraft.value = []; preferences.setExcludedAssignees([]) }
const draft = ref<Preferences>(defaultPreferences())
const localProject = ref('')
function sync() { draft.value = { ...preferences.values }; localProject.value = preferences.localProject }
watch(() => preferences.loaded, loaded => { if (loaded) sync() }, { immediate: true })
const project = computed({ get: () => isPrivate.value ? localProject.value : draft.value.mockProject, set: value => {
  if (isPrivate.value) localProject.value = value
  else if (value === '' || value === 'HUB' || value === 'WEB' || value === 'LAB') draft.value.mockProject = value
} })
function save() {
  if (!source.value) return
  if (project.value && !projects.data.value?.projects.some(item => item.key === project.value)) {
    preferences.message = '프로젝트를 확인할 수 없습니다. 목록을 다시 불러오거나 전체를 선택하세요.'; return
  }
  preferences.save(draft.value, isPrivate.value ? localProject.value : '')
}
function reset() { preferences.reset(); sync() }
</script>
<template>
  <div class="page-content settings-page">
    <div class="page-heading"><div><p class="eyebrow">Settings</p><h1>설정</h1><p class="page-description">처리 원칙을 확인하고 기본 설정을 조정하세요.</p></div></div>
    <section class="data-panel"><h2>AI·보안 정책 <UBadge color="neutral" variant="subtle">읽기 전용</UBadge></h2><dl class="policy-list"><div><dt>규칙 기반 처리 · rules-only</dt><dd>외부 LLM으로 데이터를 전송하지 않습니다. 날짜·상태·담당자·중복 제거는 결정적인 코드로 처리합니다.</dd></div><div><dt>근거와 사용자 검토</dt><dd>원본 상태와 이슈 근거를 표시합니다. 초안은 직접 검토·수정·복사하며 자동 전송하지 않습니다. 완료 행위자와 계정 활성 여부를 추정하지 않습니다.</dd></div><div><dt>사내 Jira 연결 범위</dt><dd>공개 환경은 합성 Mock입니다. 로컬 Jira 모드는 실제 조회 결과만 사용하며 읽기 전용으로 처리합니다. 조회 결과·초안·인증정보는 영구 저장하지 않으며, 사용자가 지정한 집계 제외 담당자 ID만 브라우저 설정으로 저장합니다. 조회 실패 시 Mock으로 대체하지 않습니다. 실제 완료 이력 추가 조회는 보류 상태입니다.</dd><dd><NuxtLink v-if="isPrivate" to="/private-jira">로컬 Jira 연결 관리 열기</NuxtLink><span v-else>/private-jira는 로컬 전용 경로이며 공개 환경에서는 접근할 수 없습니다.</span></dd></div></dl></section>
    <form class="data-panel" @submit.prevent="applyExclusions"><h2>담당자 집계 제외 설정</h2><p class="source-note">조회된 이슈의 담당자 목록입니다. {{ isPrivate ? '실제 Jira 전체 조회에 포함된 담당자를 사용합니다.' : 'Mock 담당자를 선택해 제외 동작을 테스트할 수 있습니다.' }} 퇴사 여부는 자동 판정하지 않습니다. 선택한 담당자의 이슈를 리소스·보고서·어시스턴트에서 제외하며 미지정 이슈는 유지합니다. 선택한 담당자 ID만 이 브라우저에 저장합니다. 새로고침·서버 재시작·연결 해제 후에도 유지하며 ‘모두 해제’로 삭제할 수 있습니다. 이름·이슈 내용·인증정보는 저장하지 않습니다. Mock과 로컬 Jira 설정은 분리합니다.</p>
      <p v-if="issues.status.value === 'pending'" role="status">담당자 목록을 불러오는 중입니다.</p><div v-else-if="issues.error.value" role="alert">담당자 목록을 불러오지 못했습니다. 로컬에서는 Jira 연결·전체 조회를 확인하세요. <UButton type="button" color="neutral" variant="outline" @click="issues.refresh()">담당자 목록 다시 불러오기</UButton></div>
      <fieldset v-else :disabled="!source || preferences.exclusionsSource !== source"><legend>집계에서 제외할 담당자</legend><label v-for="owner in owners" :key="owner.id" class="checkbox-label"><input v-model="excludedDraft" type="checkbox" :value="owner.id">{{ owner.label }}</label><p v-if="!owners.length">조회된 담당자가 없습니다.</p></fieldset>
      <p v-if="missingOwners" class="source-note">현재 조회 목록에 없는 제외 선택 {{ missingOwners }}명은 유지됩니다. 전체 해제로 초기화할 수 있습니다.</p>
      <div class="settings-actions"><UButton type="submit" :disabled="!source || preferences.exclusionsSource !== source || issues.status.value !== 'success'">담당자 제외 설정 적용</UButton><UButton type="button" color="neutral" variant="outline" @click="clearExclusions">담당자 제외 설정 모두 해제</UButton></div><p role="status" aria-live="polite">{{ preferences.exclusionMessage }}</p>
    </form>
    <form class="data-panel" @submit.prevent="save"><h2>주간 보고서·어시스턴트 기본 설정</h2><p class="source-note">저장한 값은 화면을 처음 열 때 적용합니다. 기존 보고서·TO 양식은 유지됩니다. 열려 있는 화면은 ‘저장한 기본 설정 적용’으로 조건만 적용하세요.</p>
      <fieldset :disabled="!preferences.loaded || !source"><legend class="sr-only">기본 설정 편집</legend>
        <label for="settings-project">기본 프로젝트 필터<select id="settings-project" v-model="project" :disabled="projects.status.value === 'pending'"><option value="">전체</option><option v-for="item in projects.data.value?.projects ?? []" :key="item.key" :value="item.key">{{ item.key }} · {{ item.name }}</option></select></label>
        <p v-if="projects.status.value === 'pending'" role="status">프로젝트를 불러오는 중입니다.</p><div v-if="projects.error.value" role="alert">프로젝트를 불러오지 못했습니다. 전체를 사용하거나 <UButton type="button" color="neutral" variant="outline" @click="projects.refresh()">프로젝트 다시 불러오기</UButton></div>
        <p class="source-note">{{ isPrivate ? '실제 Jira 프로젝트 선택은 현재 탭의 메모리에만 유지하며 새로고침하면 전체로 돌아갑니다. 아래 표시·말투 설정만 브라우저에 저장합니다.' : 'Mock 프로젝트 선택과 아래 설정을 이 브라우저에 저장합니다.' }}</p>
        <label class="checkbox-label"><input id="settings-completion" v-model="draft.showCompletionReview" type="checkbox">완료 업무 후보 검토 영역 기본 표시</label>
        <label for="settings-tone">어시스턴트 기본 말투<select id="settings-tone" v-model="draft.assistantTone"><option value="channel">채널 공지</option><option value="direct">개별 안내</option></select></label>
        <div class="settings-actions"><UButton type="submit">기본 설정 저장</UButton><UButton type="button" color="neutral" variant="outline" @click="reset">기본 설정 초기화</UButton></div>
      </fieldset><p v-if="!source" role="alert">연결 모드를 확인하지 못해 저장을 제한합니다.</p><p role="status" aria-live="polite">{{ preferences.message }}</p>
    </form>
  </div>
</template>
<style scoped>
.settings-page .data-panel { margin-bottom: 20px; }
.settings-page h2 { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; }
.policy-list > div { border-bottom: 1px solid var(--workspace-border-subtle); padding: 18px 0; }
.policy-list dt { font-weight: 650; margin-bottom: 8px; }
.policy-list dd { line-height: 1.9; color: var(--workspace-muted); overflow-wrap: anywhere; }
.policy-list a { color: var(--workspace-primary); text-decoration: underline; }
.settings-page fieldset { border: 0; padding: 0; min-width: 0; }
.settings-page label { display: grid; gap: 8px; margin: 20px 0; }
.settings-page select { border: 1px solid var(--workspace-border); border-radius: 6px; min-height: 44px; padding: 10px; width: 100%; max-width: 420px; background: var(--workspace-surface); }
.settings-page .checkbox-label { display: flex; align-items: center; min-height: 44px; }
.checkbox-label input { width: 18px; height: 18px; accent-color: var(--workspace-primary); }
.settings-actions { display: flex; gap: 12px; flex-wrap: wrap; margin: 20px 0; }
</style>
