import { projectsResponseSchema } from '../../shared/issues'
import { workspaceRequest } from '../utils/workspace'
export default defineEventHandler(event => projectsResponseSchema.parse({ projects: workspaceRequest(event).projects }))
