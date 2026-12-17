import { z } from 'zod'
import { normalizeIssues, projectSchema } from '../../shared/issues'
import { mockIssues, mockProjects, dataAsOf } from '../data/issues'
export function readWorkspace() {
  const projects = z.array(projectSchema).parse(mockProjects)
  const result = normalizeIssues(mockIssues)
  for (const issue of result.issues) if (!projects.some(p => p.key === issue.project.key && p.name === issue.project.name)) throw new Error('프로젝트 불일치')
  return { ...result, projects, dataAsOf }
}
