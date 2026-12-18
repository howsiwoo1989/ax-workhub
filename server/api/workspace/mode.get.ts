import { privateJiraEnabled } from '../../utils/private-jira-guard'
export default defineEventHandler(() => ({ source: privateJiraEnabled(Boolean(import.meta.dev)) ? 'jira' as const : 'mock' as const }))
