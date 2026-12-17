import { env } from 'node:process'

export default defineNuxtConfig({
  compatibilityDate: '2025-07-01',
  // 개발 서버와 검증 빌드의 생성 파일 충돌을 피할 때 지정합니다.
  buildDir: env.AX_BUILD_DIR || '.nuxt',
  devtools: { enabled: false },
  modules: ['@nuxt/ui', '@pinia/nuxt'],
  css: ['~/assets/css/main.css'],
  ui: { fonts: false },
  colorMode: { preference: 'light' },
  icon: { serverBundle: { collections: ['lucide'] } },
  runtimeConfig: {
    openaiApiKey: '',
    jiraBaseUrl: '',
    jiraEmail: '',
    jiraApiToken: '',
  },
  app: {
    head: {
      htmlAttrs: { lang: 'ko' },
      title: 'AX WorkHub · 업무 워크스페이스',
      meta: [{ name: 'description', content: 'Jira 업무 현황과 주간 보고를 정리하는 업무 워크스페이스 AX WorkHub' }],
    },
  },
  typescript: { strict: true },
})
