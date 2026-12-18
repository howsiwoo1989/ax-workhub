import { spawn } from 'node:child_process'
const child = spawn(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', 'dev', '--host', '127.0.0.1'], {
  stdio: 'inherit', env: { ...process.env, AX_PRIVATE_JIRA: process.argv.includes('--mock') ? '0' : '1' }, windowsHide: true,
})
child.on('exit', code => process.exit(code ?? 1))
