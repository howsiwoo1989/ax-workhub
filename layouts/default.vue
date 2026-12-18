<script setup lang="ts">
import { navigation } from '~/shared/navigation'
const route = useRoute()
const workspace = useWorkspaceStore()
const { isPrivate } = await useWorkspaceMode()
if (isPrivate.value) useHead({ meta: [{ name: 'robots', content: 'noindex, nofollow' }, { name: 'referrer', content: 'no-referrer' }] })
const revision = useState('workspace-revision', () => 0)
const current = computed(() => navigation.find(item => item.path === route.path))
watch(() => route.path, () => workspace.closeNavigation())
function restoreMenuFocus() {
  document.getElementById('navigation-trigger')?.focus()
}
</script>

<template>
  <div class="workspace-shell">
    <a href="#main-content" class="skip-link">본문으로 건너뛰기</a>
    <aside class="desktop-sidebar"><WorkspaceNavigation /></aside>
    <USlideover v-model:open="workspace.navigationOpen" side="left" title="워크스페이스 메뉴" description="이동할 메뉴를 선택하세요." :ui="{ content: 'max-w-[288px]', body: 'p-0', header: 'min-h-16' }" @after:leave="restoreMenuFocus">
      <template #body><WorkspaceNavigation @navigate="workspace.closeNavigation" /></template>
    </USlideover>
    <div class="workspace-main">
      <header class="topbar">
        <div class="breadcrumb">
          <UButton id="navigation-trigger" class="mobile-menu" icon="i-lucide-menu" color="neutral" variant="ghost" aria-label="메뉴 열기" @click="workspace.openNavigation" />
          <span class="breadcrumb-root">워크스페이스</span><UIcon class="breadcrumb-root" name="i-lucide-chevron-right" /><span>{{ current?.label ?? '페이지' }}</span>
        </div>
        <div class="topbar-status"><span class="status-dot" />{{ isPrivate ? '로컬 Jira 모드' : 'Mock 모드' }}<span class="topbar-divider" /><span class="stage-label">업무 현황</span></div>
      </header>
      <JiraWorkspaceConnection v-if="isPrivate" />
      <main :key="revision" id="main-content" tabindex="-1"><slot /></main>
      <footer class="page-footer"><span>AX WorkHub · 업무 워크스페이스</span><span>프로젝트 현황 · 주간 업무 보고</span></footer>
    </div>
  </div>
</template>
