import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { normalizeTime, parseRememberedDefaults, parseTags, resolveEntryDefaults } from '@/features/transactions/entry-defaults'

describe('parseTags', () => {
  test('splits, strips #, trims and de-duplicates', () => {
    assert.deepEqual(parseTags(' trip-goa, #work ,work,, ##food '), ['trip-goa', 'work', 'food'])
  })
  test('keeps tags within the stored limits (30 chars, 10 tags)', () => {
    assert.equal(parseTags('a'.repeat(50))[0].length, 30)
    assert.equal(parseTags(Array.from({ length: 15 }, (_, i) => `t${i}`).join(',')).length, 10)
  })
})

describe('normalizeTime', () => {
  test('accepts HH:mm, drops seconds, falls back to noon', () => {
    assert.equal(normalizeTime('09:05'), '09:05')
    assert.equal(normalizeTime('21:30:15'), '21:30')
    assert.equal(normalizeTime(''), '12:00')
    assert.equal(normalizeTime('25:99'), '12:00')
  })
})

describe('remembered defaults', () => {
  test('ignores malformed storage', () => {
    assert.deepEqual(parseRememberedDefaults('not json'), {})
    assert.deepEqual(parseRememberedDefaults('[1,2]'), {})
    assert.deepEqual(parseRememberedDefaults(JSON.stringify({ expense: { paymentMethodId: 1, accountId: {} } })), {})
    assert.deepEqual(parseRememberedDefaults(JSON.stringify({ expense: { paymentMethodId: 'pm-upi', accountId: 'a1' } })), {
      expense: { paymentMethodId: 'pm-upi', accountId: 'a1' },
    })
  })

  const usable = { accountIds: new Set(['a1']), methodIds: new Set(['pm-upi', 'pm-bank']) }

  test('uses remembered ids that still exist', () => {
    const r = { expense: { paymentMethodId: 'pm-bank', accountId: 'a1' } }
    assert.deepEqual(resolveEntryDefaults('expense', r, usable), { paymentMethodId: 'pm-bank', accountId: 'a1' })
  })

  test('drops ids of deleted or archived accounts/methods', () => {
    const r = { expense: { paymentMethodId: 'pm-deleted', accountId: 'a-deleted' } }
    assert.deepEqual(resolveEntryDefaults('expense', r, usable), { paymentMethodId: 'pm-upi', accountId: '' })
  })

  test('falls back to a sensible method per type, or none if that is archived too', () => {
    assert.equal(resolveEntryDefaults('income', {}, usable).paymentMethodId, 'pm-bank')
    assert.equal(resolveEntryDefaults('expense', {}, { accountIds: new Set(), methodIds: new Set() }).paymentMethodId, '')
  })
})
