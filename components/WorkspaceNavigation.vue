<script setup lang="ts">
import { navigation } from '~/shared/navigation'
const { isPrivate } = await useWorkspaceMode()
defineEmits<{ navigate: [] }>()
</script>

<template>
  <div class="sidebar-content">
    <NuxtLink to="/dashboard" class="brand" aria-label="AX WorkHub 대시보드" @click="$emit('navigate')">
      <span class="brand-mark"><UIcon name="i-lucide-workflow" /></span>
      <span>AX <strong>WorkHub</strong><small>업무를 연결하는 워크스페이스</small></span>
    </NuxtLink>
    <div class="workspace-label"><span class="workspace-avatar">AX</span><div>업무 워크스페이스<small>프로젝트 · 주간 보고</small></div></div>
    <p class="nav-caption">워크스페이스</p>
    <nav aria-label="주 메뉴" class="navigation">
      <NuxtLink v-for="item in navigation" :key="item.path" :to="item.path" class="nav-link" @click="$emit('navigate')">
        <UIcon :name="item.icon" /><span>{{ item.label }}</span>
        <span v-if="item.path === '/ai-report'" class="nav-tag">MVP</span>
      </NuxtLink>
    </nav>
    <div class="sidebar-bottom">
      <div class="demo-note"><UIcon name="i-lucide-flask-conical" /><strong>데이터 연결 상태</strong><p>{{ isPrivate ? '로컬 Jira 모드입니다. 상단에서 연결·전체 조회를 진행하세요.' : '가상 Mock 데이터를 사용합니다.' }}</p></div>
      <div class="profile"><span class="profile-avatar">AX</span><div>AX WorkHub<small>업무 현황과 보고서 관리</small></div></div>
    </div>
  </div>
</template>
