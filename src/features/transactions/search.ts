import { z } from 'zod'

export const SORT_OPTIONS = ['newest', 'oldest', 'highest', 'lowest'] as const
export const PERIOD_OPTIONS = ['month', 'year', 'all', 'custom'] as const

const opt = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined)

export const transactionsSearchSchema = z.object({
  q: opt(z.string()),
  type: opt(z.enum(['expense', 'income', 'transfer'])),
  category: opt(z.string()),
  account: opt(z.string()),
  method: opt(z.string()),
  tag: opt(z.string()),
  period: opt(z.enum(PERIOD_OPTIONS)),
  month: opt(z.string().regex(/^\d{4}-\d{2}$/)),
  year: opt(z.string().regex(/^\d{4}$/)),
  from: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  to: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)),
  sort: opt(z.enum(SORT_OPTIONS)),
})

export type TransactionsSearch = z.infer<typeof transactionsSearchSchema>

export const monthSearchSchema = z.object({
  month: opt(z.string().regex(/^\d{4}-\d{2}$/)),
})
