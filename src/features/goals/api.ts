import { db } from '@/db/db'
import type { Goal, GoalContribution } from '@/db/schema'
import { todayISO } from '@/lib/dates'
import { round2, uid } from '@/lib/utils'

export type GoalInput = Pick<Goal, 'name' | 'targetAmount' | 'targetDate' | 'icon' | 'color' | 'notes'>

export async function saveGoal(input: GoalInput, existing?: Goal): Promise<Goal> {
  const now = Date.now()
  if (existing) {
    const next = { ...existing, ...input, targetAmount: round2(input.targetAmount), updatedAt: now }
    await db.goals.put(next)
    await syncAchieved(existing.id)
    return next
  }
  const goal: Goal = {
    ...input,
    id: uid(),
    targetAmount: round2(input.targetAmount),
    status: 'active',
    achievedOn: null,
    createdAt: now,
    updatedAt: now,
  }
  await db.goals.add(goal)
  return goal
}

async function syncAchieved(goalId: string) {
  const goal = await db.goals.get(goalId)
  if (!goal || goal.status === 'archived') return
  const contributions = await db.goalContributions.where('goalId').equals(goalId).toArray()
  const saved = round2(contributions.reduce((s, c) => s + c.amount, 0))
  if (saved >= goal.targetAmount && goal.status !== 'achieved') {
    await db.goals.update(goalId, { status: 'achieved', achievedOn: todayISO(), updatedAt: Date.now() })
  } else if (saved < goal.targetAmount && goal.status === 'achieved') {
    await db.goals.update(goalId, { status: 'active', achievedOn: null, updatedAt: Date.now() })
  }
}

export async function addContribution(goalId: string, amount: number, date: string, note: string) {
  await db.transaction('rw', db.goals, db.goalContributions, async () => {
    await db.goalContributions.add({ id: uid(), goalId, amount: round2(amount), date, note, createdAt: Date.now() })
    await syncAchieved(goalId)
  })
}

/** Removes a contribution and returns it (for undo). */
export async function deleteContribution(id: string): Promise<GoalContribution | null> {
  return db.transaction('rw', db.goals, db.goalContributions, async () => {
    const c = await db.goalContributions.get(id)
    if (!c) return null
    await db.goalContributions.delete(id)
    await syncAchieved(c.goalId)
    return c
  })
}

export async function restoreContribution(c: GoalContribution) {
  await db.transaction('rw', db.goals, db.goalContributions, async () => {
    if (!(await db.goals.get(c.goalId))) return
    await db.goalContributions.put(c)
    await syncAchieved(c.goalId)
  })
}

export async function setGoalArchived(goal: Goal, archived: boolean) {
  await db.goals.update(goal.id, { status: archived ? 'archived' : 'active', updatedAt: Date.now() })
  if (!archived) await syncAchieved(goal.id)
}

export async function deleteGoal(id: string) {
  await db.transaction('rw', db.goals, db.goalContributions, async () => {
    await db.goalContributions.where('goalId').equals(id).delete()
    await db.goals.delete(id)
  })
}
