export function usePreferences() {
  const preferences = usePreferencesStore()
  const mode = useNuxtData<{ source: 'mock' | 'jira' }>('workspace-mode')
  onMounted(() => {
    preferences.load()
    watch(() => mode.data.value?.source, source => { if (source) preferences.loadExclusions(source) }, { immediate: true })
  })
  return preferences
}
