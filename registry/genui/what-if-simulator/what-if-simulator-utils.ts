export type FactValue = boolean | number | string
export type FactValues = Record<string, FactValue>

export type Condition = {
  factId: string
  is: "equal-to" | "not-equal-to" | "at-least" | "at-most"
  value: FactValue
}

type Branch = { outcomeId: string; because: string }
export type Check = Branch & { when: Condition[] }

/** Whether one condition holds. A fact with no value never matches. */
export function holds(c: Partial<Condition>, facts: FactValues): boolean {
  const fact = c.factId === undefined ? undefined : facts[c.factId]
  if (fact === undefined || c.value === undefined) return false
  if (c.is === "equal-to") return fact === c.value
  if (c.is === "not-equal-to") return fact !== c.value
  if (typeof fact !== "number" || typeof c.value !== "number") return false
  if (c.is === "at-least") return fact >= c.value
  if (c.is === "at-most") return fact <= c.value
  return false
}

/**
 * Runs the rule: the first check whose conditions all hold decides, else
 * `otherwise`. `index` is the check that decided, or -1 for `otherwise`.
 */
export function runRule(
  facts: FactValues,
  checks: Check[],
  otherwise: Branch,
): Branch & { index: number } {
  const index = checks.findIndex(
    (c) => c.when.length > 0 && c.when.every((w) => holds(w, facts)),
  )
  const { outcomeId, because } = index < 0 ? otherwise : checks[index]
  return { outcomeId, because, index }
}

/** Ids of the facts that differ from the case as it happened. */
export function changedFacts(now: FactValues, original: FactValues): string[] {
  return Object.keys(original).filter((id) => now[id] !== original[id])
}

/** 'Yes', '12 days', '1 day' or the option itself. */
export function formatFact(
  value: FactValue,
  unit: string | undefined,
  locale: string,
): string {
  if (typeof value === "boolean") return value ? "Yes" : "No"
  if (typeof value === "string") return value
  const n = new Intl.NumberFormat(locale).format(value)
  if (!unit) return n
  // The agent sends plurals; the common time units read right for one.
  const one = /^(minute|hour|day|week|month|year|night|item)s$/.exec(unit)
  return `${n} ${value === 1 && one ? one[1] : unit}`
}
