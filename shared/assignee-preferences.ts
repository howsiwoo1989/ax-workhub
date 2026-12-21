import { z } from 'zod'
import { excludedAssigneeIdsSchema } from './assignee-scope'

export type AssigneePreferencesSource = 'mock' | 'jira'
export const assigneePreferencesKey = (source: AssigneePreferencesSource) => `ax-workhub.assignee-exclusions.v1.${source}`
export const assigneePreferencesSchema = z.object({ version: z.literal(1), source: z.enum(['mock', 'jira']), ids: excludedAssigneeIdsSchema }).strict()
type StorageReader = Pick<Storage, 'getItem'>
type StorageWriter = Pick<Storage, 'setItem' | 'removeItem'>
export function readAssigneePreferences(storage: StorageReader, source: AssigneePreferencesSource) {
  let raw: string | null
  try { raw = storage.getItem(assigneePreferencesKey(source)) }
  catch { return { ids: [] as string[], status: 'unavailable' as const } }
  if (raw === null) return { ids: [] as string[], status: 'empty' as const }
  try {
    const value = assigneePreferencesSchema.parse(JSON.parse(raw))
    if (value.source === source) return { ids: value.ids, status: 'loaded' as const }
  } catch { /* 손상되거나 범위를 벗어난 값은 적용하지 않고 원본 저장값은 보존합니다. */ }
  return { ids: [] as string[], status: 'invalid' as const }
}
export function writeAssigneePreferences(storage: StorageWriter, source: AssigneePreferencesSource, ids: unknown) {
  const value = assigneePreferencesSchema.parse({ version: 1, source, ids })
  if (value.ids.length) storage.setItem(assigneePreferencesKey(source), JSON.stringify(value))
  else storage.removeItem(assigneePreferencesKey(source))
  return value.ids
}
