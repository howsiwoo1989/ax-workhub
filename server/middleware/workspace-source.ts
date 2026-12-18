import { guardPrivateJira, privateJiraEnabled } from '../utils/private-jira-guard'
export default defineEventHandler(event => {
  if (privateJiraEnabled(Boolean(import.meta.dev))) guardPrivateJira(event)
})
