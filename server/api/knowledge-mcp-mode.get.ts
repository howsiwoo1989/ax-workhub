import { setHeader } from 'h3'
import { knowledgeMcpEnabled } from '../utils/knowledge-mcp'

export default defineEventHandler(event => {
  setHeader(event, 'Cache-Control', 'private, no-store')
  return { mode: knowledgeMcpEnabled(Boolean(import.meta.dev)) ? 'local-stdio' as const : 'snapshot-preview' as const }
})
