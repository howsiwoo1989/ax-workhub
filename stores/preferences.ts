import { defaultPreferences, preferencesSchema, preferencesStorageKey, readPreferences, writePreferences } from '~/shared/preferences'
import { excludedAssigneeIdsSchema } from '~/shared/assignee-scope'
import { readAssigneePreferences, writeAssigneePreferences, type AssigneePreferencesSource } from '~/shared/assignee-preferences'

export const usePreferencesStore = defineStore('preferences', () => {
  const values = ref(defaultPreferences())
  const loaded = ref(false)
  const message = ref('')
  // 실제 Jira 프로젝트 키는 저장하지 않으며 현재 탭에서만 사용합니다.
  const localProject = ref('')
  const excludedAssigneeIds = ref<string[]>([])
  const exclusionsSource = ref<AssigneePreferencesSource>()
  const exclusionMessage = ref('')
  function loadExclusions(source: AssigneePreferencesSource) {
    if (!import.meta.client || exclusionsSource.value === source) return
    excludedAssigneeIds.value = []
    exclusionMessage.value = ''
    try {
      const result = readAssigneePreferences(localStorage, source)
      excludedAssigneeIds.value = result.ids
      if (result.status === 'invalid') exclusionMessage.value = '저장된 담당자 제외 설정의 형식을 확인할 수 없어 적용하지 않았습니다. 담당자를 다시 선택해 주세요.'
      if (result.status === 'unavailable') exclusionMessage.value = '담당자 제외 설정을 읽지 못했습니다. 현재 탭에서 다시 선택해 주세요.'
    } catch { exclusionMessage.value = '저장소를 사용할 수 없어 담당자 제외 설정을 복원하지 못했습니다.' }
    exclusionsSource.value = source
  }
  function setExcludedAssignees(ids: unknown) {
    excludedAssigneeIds.value = excludedAssigneeIdsSchema.parse(ids)
    if (!exclusionsSource.value) { exclusionMessage.value = '연결 모드를 확인하지 못해 현재 탭에만 적용했습니다.'; return }
    try {
      writeAssigneePreferences(localStorage, exclusionsSource.value, excludedAssigneeIds.value)
      exclusionMessage.value = excludedAssigneeIds.value.length ? '담당자 제외 설정을 이 브라우저에 저장했습니다. 기존 초안은 유지되며 다시 생성할 때 반영됩니다.' : '이 모드의 담당자 제외 설정을 해제하고 저장값을 삭제했습니다.'
    } catch {
      exclusionMessage.value = excludedAssigneeIds.value.length ? '담당자 제외 설정을 저장하지 못했습니다. 현재 탭에만 적용되며 새로고침 시 이전 저장값이 적용될 수 있습니다.' : '현재 탭의 제외 설정은 해제했지만 저장값을 삭제하지 못했습니다. 새로고침 시 이전 설정이 돌아올 수 있습니다.'
    }
  }
  function load() {
    if (loaded.value || !import.meta.client) return
    try {
      const result = readPreferences(localStorage)
      values.value = result.value
      if (result.status === 'invalid') message.value = '저장된 설정 형식을 확인할 수 없어 기본값을 사용합니다.'
      if (result.status === 'unavailable') message.value = '저장소를 읽지 못해 기본값을 사용합니다.'
    } catch { message.value = '저장소를 사용할 수 없어 기본값을 사용합니다.' }
    loaded.value = true
  }
  function save(input: unknown, project: string) {
    values.value = preferencesSchema.parse(input)
    localProject.value = project
    try { writePreferences(localStorage, values.value); message.value = '기본 설정을 저장했습니다. 열려 있는 보고서·초안은 유지됩니다.' }
    catch { message.value = '브라우저에 저장하지 못했습니다. 현재 탭에만 적용됩니다.' }
  }
  function reset() {
    values.value = defaultPreferences(); localProject.value = ''
    try { localStorage.removeItem(preferencesStorageKey); message.value = '기본 설정만 초기화했습니다. TO 양식과 편집 초안은 유지됩니다.' }
    catch { message.value = '현재 탭의 설정만 초기화했습니다. 저장소 삭제 실패로 새로고침하면 이전 설정이 돌아올 수 있습니다.' }
  }
  return { exclusionsSource, exclusionMessage, loadExclusions, excludedAssigneeIds, setExcludedAssignees, values, loaded, message, localProject, load, save, reset }
})
