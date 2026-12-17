import { filterIssues, issuesResponseSchema } from '../../shared/issues'
import { workspaceRequest } from '../utils/workspace'
export default defineEventHandler(event => {
  const data = workspaceRequest(event)
  return issuesResponseSchema.parse({ issues: filterIssues(data.issues, data.projectKey), dataAsOf: data.dataAsOf, duplicateCount: data.duplicateCount })
})
