import { privateSession, destroySession } from '../../utils/private-jira-session'
export default defineEventHandler(event => {
  const { id } = privateSession(event)
  destroySession(id)
  deleteCookie(event, 'ax-private-jira', { path: '/' })
  deleteCookie(event, 'ax-private-jira', { path: '/api/private-jira' })
  return { disconnected: true }
})
