<script setup lang="ts">
import { navigation } from '~/shared/navigation'
const props = defineProps<{ path: string }>()
const item = computed(() => navigation.find(entry => entry.path === props.path)!)
useHead(() => ({ title: `${item.value.label} · AX WorkHub` }))
</script>

<template>
  <div class="page-content">
    <div class="page-heading"><div><p class="eyebrow">{{ item.english }}</p><h1>{{ item.label }}</h1><p class="page-description">{{ item.description }}</p></div><UBadge color="neutral" variant="subtle" size="lg">{{ item.phase }} 예정</UBadge></div>
    <template v-if="path === '/dashboard'">
      <section class="welcome-panel" aria-labelledby="welcome-title">
        <div class="welcome-copy"><span class="welcome-label"><span class="status-dot" />나의 업무를 위한 워크스페이스</span><h2 id="welcome-title">업무의 흐름을 연결하고,<br>더 중요한 결정에 집중하세요.</h2><p>업무 현황부터 주간 보고까지.<br>반복되는 취합을 줄이는 AX WorkHub를 만들어갑니다.</p><UButton to="/ai-report" trailing-icon="i-lucide-arrow-up-right" size="lg">보고서 공간 살펴보기</UButton></div>
        <div class="flow-visual" aria-label="업무 수집, 정리, 보고의 설계 흐름"><div class="flow-node"><span><UIcon name="i-lucide-folder-kanban" /></span><div><strong>업무 수집</strong><small>Mock Jira 데이터</small></div><UIcon name="i-lucide-check" /></div><div class="flow-line" /><div class="flow-node flow-node-center"><span><UIcon name="i-lucide-workflow" /></span><div><strong>맥락에 맞게 정리</strong><small>그룹핑 · 중복 제거</small></div><UIcon name="i-lucide-arrow-down" /></div><div class="flow-line" /><div class="flow-node"><span><UIcon name="i-lucide-file-check-2" /></span><div><strong>검토 가능한 보고서</strong><small>Markdown 수정 · 복사</small></div><UIcon name="i-lucide-check" /></div><p>구현 예정인 데이터 흐름입니다</p></div>
      </section>
      <div class="section-heading"><h2>워크스페이스 둘러보기</h2><span>작게 만들고, 단계별로 검증합니다</span></div>
      <section class="feature-grid" aria-label="주요 기능">
        <NuxtLink v-for="feature in navigation.slice(1, 4)" :key="feature.path" :to="feature.path" class="feature-card"><span class="feature-icon"><UIcon :name="feature.icon" /></span><div class="feature-title"><h3>{{ feature.label }}</h3><UIcon name="i-lucide-arrow-up-right" /></div><p>{{ feature.description }}</p><span class="feature-phase">{{ feature.phase }} 예정</span></NuxtLink>
      </section>
      <section class="build-strip" aria-label="현재 구현 상태"><div class="build-icon"><UIcon name="i-lucide-blocks" /></div><div><h2>지금은, 기반을 다지는 중입니다.</h2><p>관리자 레이아웃과 메뉴 연결이 준비되었습니다. 업무 목록과 현황 차트는 다음 단계에서 연결합니다.</p></div><UBadge color="primary" variant="subtle">1단계</UBadge></section>
    </template>
    <section v-else class="empty-panel" aria-labelledby="empty-title"><span class="empty-icon"><UIcon :name="item.icon" /></span><UBadge color="neutral" variant="subtle">준비 중</UBadge><h2 id="empty-title">{{ item.label }} 공간을 준비하고 있어요</h2><p>{{ item.detail }}</p><UButton to="/dashboard" color="neutral" variant="outline" leading-icon="i-lucide-arrow-left">대시보드로 돌아가기</UButton><div class="empty-note"><UIcon name="i-lucide-info" />이 메뉴의 기능은 아직 제공되지 않습니다.</div></section>
    <p class="data-notice"><UIcon name="i-lucide-shield-check" />외부 서비스 미연결 · 실제 업무 데이터 미사용 · AI 호출 없음</p>
  </div>
</template>
