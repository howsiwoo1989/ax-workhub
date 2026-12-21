import { z } from 'zod'
import { jiraProjectKeySchema } from '../../shared/private-jira'
import { PrivateJiraError } from '../../shared/private-jira-errors'

const settingsSchema = z.object({
  site: z.url().refine(value => {
    try {
      const url = new URL(value)
      return url.protocol === 'https:' && /^[a-z0-9-]+\.atlassian\.net$/.test(url.hostname)
        && url.hostname !== 'example.atlassian.net' && !url.username && !url.password && !url.port
        && url.pathname === '/' && !url.search && !url.hash
    } catch { return false }
  }),
  projectKey: jiraProjectKeySchema,
})
export type PrivateJiraSettings = z.infer<typeof settingsSchema>
export function readPrivateJiraSettings(env: Record<string, string | undefined> = process.env): PrivateJiraSettings {
  const parsed = settingsSchema.safeParse({ site: env.AX_JIRA_SITE, projectKey: env.AX_JIRA_PROJECT })
  if (!parsed.success) throw new PrivateJiraError('JIRA_CONFIG_REQUIRED')
  return parsed.data
}
