import { spawn } from 'node:child_process'
const child = spawn(process.execPath, ['node_modules/nuxt/bin/nuxt.mjs', 'dev', '--host', '127.0.0.1', '--port', '3100'], {
  stdio: 'inherit', env: { ...process.env, AX_PRIVATE_JIRA: '1' },
})
child.on('exit', code => process.exit(code ?? 1))
