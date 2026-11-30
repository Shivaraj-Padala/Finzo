import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { parseBackup } from '@/db/backup'
import { defaultAccounts, defaultCategories, defaultPaymentMethods } from '@/db/defaults'
import { BACKUP_VERSION, DEFAULT_SETTINGS, type Backup } from '@/db/schema'
import { AppError } from '@/lib/errors'
import { recurring, tx } from './helpers'

function backup(patch: Partial<Backup['data']> = {}, extra: Record<string, unknown> = {}) {
  const data: Backup['data'] = {
    categories: defaultCategories(1),
    paymentMethods: defaultPaymentMethods(1),
    accounts: defaultAccounts(1),
    transactions: [],
    recurring: [],
    loans: [],
    occurrences: [],
    budgets: [],
    goals: [],
    goalContributions: [],
    settings: [{ ...DEFAULT_SETTINGS, createdAt: 1 }],
    ...patch,
  }
  return JSON.stringify({ app: 'finzo', version: BACKUP_VERSION, exportedAt: '2026-11-30T00:00:00.000Z', data, ...extra })
}

const rejects = (json: string, pattern: RegExp) =>
  assert.throws(
    () => parseBackup(json),
    (err: unknown) => err instanceof AppError && pattern.test(err.message),
  )

describe('parseBackup', () => {
  test('accepts a valid backup', () => {
    const data = parseBackup(backup({ transactions: [tx({ type: 'expense', amount: 120, date: '2026-11-02T10:00' })] }))
    assert.equal(data.transactions.length, 1)
    assert.equal(data.categories.length, defaultCategories().length)
  })

  test('rejects malformed JSON and non-Finzo files with a readable message', () => {
    rejects('{nope', /not valid JSON/)
    rejects(JSON.stringify({ hello: 'world' }), /doesn't look like a Finzo backup/)
  })

  test('rejects backups from a newer app version instead of guessing', () => {
    rejects(backup({}, { version: BACKUP_VERSION + 1 }), /newer version/)
  })

  test('rejects an invalid currency code (it would break number formatting everywhere)', () => {
    rejects(backup({ settings: [{ ...DEFAULT_SETTINGS, currency: '1@#' }] }), /settings/)
  })

  test('rejects duplicate ids instead of failing half-way through the restore', () => {
    const t = tx({ type: 'expense', amount: 5, date: '2026-11-02T10:00' })
    rejects(backup({ transactions: [t, { ...t }] }), /duplicate transactions/)
  })

  test('restores backups written by older versions: long tags are trimmed, custom intervals clamped', () => {
    const longTag = 'x'.repeat(45)
    const data = parseBackup(
      backup({
        transactions: [tx({ type: 'expense', amount: 5, date: '2026-11-02T10:00', tags: [longTag] })],
        recurring: [recurring({ anchorDate: '2026-11-01', customEvery: 999 })],
      }),
    )
    assert.equal(data.transactions[0].tags[0].length, 30)
    assert.equal(data.recurring[0].customEvery, 365)
  })

  test('drops unknown fields', () => {
    const t = { ...tx({ type: 'income', amount: 5, date: '2026-11-02T10:00' }), injected: '<script>' }
    const data = parseBackup(backup({ transactions: [t as never] }))
    assert.equal('injected' in data.transactions[0], false)
  })
})
