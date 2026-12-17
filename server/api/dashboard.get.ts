import { countIssues, filterIssues, dashboardResponseSchema } from '../../shared/issues'
import { workspaceRequest } from '../utils/workspace'
export default defineEventHandler(event => {
  const data = workspaceRequest(event)
  const issues = filterIssues(data.issues, data.projectKey)
  return dashboardResponseSchema.parse({ counts: countIssues(issues), projects: data.projects.filter(p => !data.projectKey || p.key === data.projectKey).map(project => ({ project, counts: countIssues(filterIssues(issues, project.key)) })), dataAsOf: data.dataAsOf, duplicateCount: data.duplicateCount })
})
