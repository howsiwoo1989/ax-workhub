import { readFile } from 'node:fs/promises'
import { parseEnv } from 'node:util'

export async function loadEvaluationKey(environment: NodeJS.ProcessEnv = process.env, path = '.env.local') {
  if (environment.OPENAI_API_KEY?.trim()) return environment.OPENAI_API_KEY.trim()
  try { return parseEnv(await readFile(path, 'utf8')).OPENAI_API_KEY?.trim() ?? '' }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return ''
    throw Error('로컬 평가 키 파일을 읽을 수 없습니다. 파일 내용을 로그에 출력하지 않습니다.')
  }
}
