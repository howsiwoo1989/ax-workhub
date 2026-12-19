import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

test('웹앱 런타임은 평가 모듈·OpenAI 키·OpenAI 호출에 의존하지 않는다', () => {
  const files = ['app.vue', 'app.config.ts', 'nuxt.config.ts'].filter(path => existsSync(path))
  function collect(directory: string) {
    if (!existsSync(directory)) return
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name)
      if (entry.isDirectory()) collect(path)
      else if (entry.isFile() && /\.(?:ts|vue|[cm]?js)$/.test(entry.name)) files.push(path)
    }
  }
  for (const directory of ['pages', 'components', 'layouts', 'composables', 'plugins', 'middleware', 'server', 'shared', 'stores']) collect(directory)
  const forbidden = [/OPENAI_API_KEY|openaiApiKey/, /api\.openai\.com/, /['"]openai(?:\/[^'"]*)?['"]/, /scripts[\\/]ai-evaluation|scripts[\\/]evaluate-ai/]
  // 실패해도 소스·환경변수 값을 출력하지 않고 파일명만 보고합니다.
  const violations = files.filter(path => forbidden.some(pattern => pattern.test(readFileSync(path, 'utf8'))))
  assert.deepEqual(violations, [], 'LLM 키·호출·평가 모듈은 오프라인 CLI 경계에만 둡니다.')
})
