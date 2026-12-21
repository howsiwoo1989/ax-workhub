import { workspaceModeSchema } from '~/shared/workspace-source'
const parseWorkspaceMode = (value: unknown) => workspaceModeSchema.parse(value)

export async function useWorkspaceMode() {
  const result = await useFetch('/api/workspace/mode', { key: 'workspace-mode', transform: parseWorkspaceMode })
  // 모드를 확인하지 못했을 때에도 저장을 허용하지 않습니다.
  const isPrivate = computed(() => result.data.value?.source === 'jira')
  const canPersistTemplate = computed(() => result.data.value?.source === 'mock' || result.data.value?.source === 'jira')
  const source = computed(() => result.data.value?.source)
  return { isPrivate, canPersistTemplate, source }
}
