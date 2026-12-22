import { z } from 'zod'

export const teamsSendSchema = z.object({
  message: z.string().trim().min(1).max(5000),
  confirmed: z.literal(true),
  destination: z.literal('channel'),
}).strict()
export const teamsResultSchema = z.object({
  status: z.enum(['mock', 'accepted', 'failed', 'unknown']),
  reason: z.string(),
})
