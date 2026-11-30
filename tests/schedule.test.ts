import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dueDatesBetween, nthDueDate, recurringScheduleState, reminderLabel, reminderOptions } from '@/features/recurring/schedule'
import { occurrence, recurring } from './helpers'

describe('due dates', () => {
  test('month-end schedules never drift', () => {
    const r = recurring({ anchorDate: '2026-01-31' })
    assert.deepEqual([0, 1, 2, 3].map((n) => nthDueDate(r, n)), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30'])
  })

  test('paused windows and skipped ranges are not tracked', () => {
    const r = recurring({ anchorDate: '2026-01-05', skippedRanges: [{ from: '2026-02-01', to: '2026-03-31' }] })
    assert.deepEqual(dueDatesBetween(r, '2026-01-01', '2026-05-31'), ['2026-01-05', '2026-04-05', '2026-05-05'])
  })
})

describe('recurringScheduleState', () => {
  test('separates paid, missed, overdue, due today and upcoming dues', () => {
    const r = recurring({ anchorDate: '2026-08-10' })
    const occ = [
      occurrence({ sourceId: r.id, dueDate: '2026-08-10', status: 'paid', amount: 1000 }),
      occurrence({ sourceId: r.id, dueDate: '2026-09-10', status: 'missed' }),
    ]
    const state = recurringScheduleState(r, occ, '2026-11-10', 45)
    assert.deepEqual(state.pending, [
      { dueDate: '2026-09-10', state: 'missed' },
      { dueDate: '2026-10-10', state: 'overdue' },
      { dueDate: '2026-11-10', state: 'due_today' },
    ])
    assert.deepEqual(state.upcoming, [{ dueDate: '2026-12-10', state: 'upcoming' }])
    assert.equal(state.paidCount, 1)
  })
})

describe('reminders', () => {
  test('every value the app stores has a label (2 days is the default for new bills)', () => {
    assert.ok(reminderOptions().some((o) => o.value === '2'))
    assert.equal(reminderLabel(2), '2 days before')
    assert.equal(reminderLabel(-1), 'No reminder')
  })
  test('an unexpected stored value still renders instead of a blank select', () => {
    assert.ok(reminderOptions(14).some((o) => o.value === '14' && o.label === '14 days before'))
  })
})
