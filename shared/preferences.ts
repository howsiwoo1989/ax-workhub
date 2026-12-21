import { z } from 'zod'

export const preferencesStorageKey = 'ax-workhub.preferences.v1'
export const preferencesSchema = z.object({
  version: z.literal(1), mockProject: z.enum(['', 'HUB', 'WEB', 'LAB']),
  showCompletionReview: z.boolean(), assistantTone: z.enum(['channel', 'direct']),
}).strict()
export type Preferences = z.infer<typeof preferencesSchema>
export const defaultPreferences = (): Preferences => ({ version: 1, mockProject: '', showCompletionReview: true, assistantTone: 'channel' })
export type PreferencesStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
export function readPreferences(storage: Pick<PreferencesStorage, 'getItem'>) {
  let raw: string | null
  try { raw = storage.getItem(preferencesStorageKey) }
  catch { return { value: defaultPreferences(), status: 'unavailable' as const } }
  if (raw === null) return { value: defaultPreferences(), status: 'empty' as const }
  try {
    const parsed = preferencesSchema.safeParse(JSON.parse(raw))
    if (parsed.success) return { value: parsed.data, status: 'loaded' as const }
  } catch { /* 손상된 값은 삭제하지 않고 기본값을 사용합니다. */ }
  return { value: defaultPreferences(), status: 'invalid' as const }
}
export function writePreferences(storage: Pick<PreferencesStorage, 'setItem'>, input: unknown) {
  const value = preferencesSchema.parse(input)
  storage.setItem(preferencesStorageKey, JSON.stringify(value))
  return value
}
export function resolveDefaultProject(value: Preferences, source: 'mock' | 'jira' | undefined, localProject: string, projects: { key: string }[]) {
  const desired = source === 'jira' ? localProject : source === 'mock' ? value.mockProject : ''
  return projects.some(project => project.key === desired) ? desired : ''
}
