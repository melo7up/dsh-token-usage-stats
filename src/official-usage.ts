import { readFileSync, statSync } from 'node:fs'

export interface OfficialUsageDay {
  date: string
  models: Array<{ model: string, requests: number, tokens: number, costCny: number }>
  search: { calls: number, costCny: number }
}

const MAX_BYTES = 1024 * 1024

function hasKeys(value: unknown, keys: readonly string[]): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key))
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isCost(value: unknown): value is number {
  return typeof value === 'number' && value >= 0 && value <= Number.MAX_SAFE_INTEGER
}

/** Read a local official CNY overview, without inferring any per-session usage. */
export function readOfficialUsage(path: string): OfficialUsageDay | undefined {
  try {
    const file = statSync(path)
    if (!file.isFile() || file.size > MAX_BYTES) return undefined
    const data: unknown = JSON.parse(readFileSync(path, 'utf8'))
    if (!hasKeys(data, ['date', 'models', 'search'])) return undefined
    const { date, models, search } = data
    if (typeof date !== 'string' || !/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(date) || date.startsWith('0000')) {
      return undefined
    }
    const day = new Date(`${date}T00:00:00.000Z`)
    if (!Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== date) return undefined
    if (!Array.isArray(models) || !hasKeys(search, ['calls', 'costCny']) || !isCount(search.calls) || !isCost(search.costCny)) {
      return undefined
    }

    const validated: OfficialUsageDay['models'] = []
    const names = new Set<string>()
    for (const row of models as unknown[]) {
      if (!hasKeys(row, ['model', 'requests', 'tokens', 'costCny'])) return undefined
      const { model, requests, tokens, costCny } = row
      if (typeof model !== 'string' || !/^deepseek-[a-z0-9][a-z0-9.-]{0,63}$/.test(model) || names.has(model)
        || !isCount(requests) || !isCount(tokens) || !isCost(costCny)) {
        return undefined
      }
      names.add(model)
      validated.push({ model, requests, tokens, costCny })
    }
    return { date, models: validated, search: { calls: search.calls, costCny: search.costCny } }
  } catch {
    return undefined
  }
}
