export const useWorkspaceStore = defineStore('workspace', () => {
  const navigationOpen = ref(false)
  function openNavigation() { navigationOpen.value = true }
  function closeNavigation() { navigationOpen.value = false }
  return { navigationOpen, openNavigation, closeNavigation }
})
