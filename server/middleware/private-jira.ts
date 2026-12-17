import { guardPrivateJira } from '../utils/private-jira-guard'

export default defineEventHandler(event => {
  const path = getRequestURL(event).pathname
  if (path === '/private-jira' || path.startsWith('/private-jira/') || path.startsWith('/api/private-jira/')) guardPrivateJira(event)
})
