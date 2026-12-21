import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'
// 실제 로컬 식별자는 출력하거나 공개 런타임 설정으로 전달하지 않습니다.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const child = spawn(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', 'dev', '--host', '127.0.0.1'], {
  stdio: 'inherit', env: { ...process.env, AX_PRIVATE_JIRA: process.argv.includes('--mock') ? '0' : '1' }, windowsHide: true,
})
child.on('exit', code => process.exit(code ?? 1))
