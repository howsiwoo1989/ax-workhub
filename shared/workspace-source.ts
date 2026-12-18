import { z } from 'zod'
import { issueSchema, type Issue } from './issues'

export const workspaceModeSchema = z.object({ source: z.enum(['mock', 'jira']) })
export function workspaceFromSnapshot(snapshot?: { issues: Issue[]; complete: boolean; dataAsOf: string; duplicateCount: number }) {
  if (!snapshot?.complete) return null
  const issues = z.array(issueSchema).parse(snapshot.issues)
  const projects = [...new Map(issues.map(issue => [issue.project.key, issue.project])).values()]
  return { issues, projects, dataAsOf: snapshot.dataAsOf, duplicateCount: snapshot.duplicateCount }
}
