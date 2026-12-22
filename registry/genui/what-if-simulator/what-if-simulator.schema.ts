import { z } from "zod"

import { runRule } from "./what-if-simulator-utils"

/**
 * What-if Simulator: the agent's contract.
 *
 * One case and the rule the agent would apply to it, as data. The user
 * changes a fact and the card runs the rule again, so both can see whether
 * the rule holds up. The agent never states an outcome: the card works it out.
 */

const factValue = z.union([z.boolean(), z.number(), z.string()])

export const whatIfFactSchema = z.object({
  id: z.string().min(1).describe("Stable identifier. Returned in the result."),
  label: z
    .string()
    .min(1)
    .max(44)
    .describe("The fact, as a statement of at most 5 words, e.g. 'Someone was home'."),
  type: z
    .enum(["yes-no", "number", "choice"])
    .describe("How the user changes it."),
  value: factValue.describe(
    "DATA-BOUND. The value in the real case: true or false for 'yes-no', a number for 'number', one of `options` for 'choice'.",
  ),
  options: z
    .array(z.string().min(1).max(20))
    .min(2)
    .max(4)
    .optional()
    .describe("Required for 'choice'. 1 or 2 words each."),
  min: z.number().optional().describe("Required for 'number'."),
  max: z.number().optional().describe("Required for 'number'."),
  step: z.number().positive().optional().describe("For 'number'. Default 1."),
  unit: z
    .string()
    .max(12)
    .optional()
    .describe("For 'number', one word, e.g. 'days'. Written after the number."),
})

export const whatIfConditionSchema = z.object({
  factId: z.string(),
  is: z
    .enum(["equal-to", "not-equal-to", "at-least", "at-most"])
    .describe("'at-least' and 'at-most' are for number facts only."),
  value: factValue,
})

const because = z
  .string()
  .min(1)
  .max(220)
  .describe(
    "Why the rule lands here, in one sentence. Name no number or value the user can change: the sentence stays the same when they do. At most 18 words.",
  )

export const whatIfCheckSchema = z.object({
  when: z
    .array(whatIfConditionSchema)
    .min(1)
    .max(3)
    .describe("All of them must hold."),
  outcomeId: z.string(),
  because,
})

export const whatIfOutcomeSchema = z.object({
  id: z.string().min(1).describe("Stable identifier. Returned in the result."),
  label: z.string().min(1).max(24).describe("In 1 or 2 words, e.g. 'On time'."),
  tone: z
    .enum(["success", "warning", "destructive", "info"])
    .default("info")
    .describe("'info' when the outcome is neither good nor bad."),
})

export const whatIfSimulatorSchema = z
  .object({
    title: z
      .string()
      .max(60)
      .describe("The case, in at most 6 words, e.g. 'Leah's holiday home claim'."),
    rule: z
      .string()
      .max(180)
      .describe(
        "The rule being tested, in one plain sentence of at most 15 words, e.g. 'Count 30 days from the discovery, unless they could have known.'",
      ),
    mode: z
      .enum(["explore", "check"])
      .default("explore")
      .describe(
        "'explore' lets the user try facts; nothing is sent. 'check' also asks whether the outcome on screen is right and waits for the answer.",
      ),
    facts: z
      .array(whatIfFactSchema)
      .min(1)
      .max(5)
      .describe("The facts the rule depends on, most telling first."),
    outcomes: z.array(whatIfOutcomeSchema).min(2).max(4),
    checks: z
      .array(whatIfCheckSchema)
      .min(1)
      .max(6)
      .describe(
        "The rule as an ordered list. The first check whose conditions all hold decides, so put exceptions first.",
      ),
    otherwise: z
      .object({ outcomeId: z.string(), because })
      .describe("The outcome when no check holds."),
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message })
    const facts = new Map(v.facts.map((f) => [f.id, f]))
    const outcomes = new Set(v.outcomes.map((o) => o.id))
    if (facts.size !== v.facts.length) {
      issue(["facts"], "Every fact needs its own id.")
    }
    if (outcomes.size !== v.outcomes.length) {
      issue(["outcomes"], "Every outcome needs its own id.")
    }

    /** What is wrong with a value for this fact, if anything. */
    const problem = (f: z.infer<typeof whatIfFactSchema>, value: unknown) => {
      if (f.type === "yes-no") {
        return typeof value === "boolean" ? null : "must be true or false"
      }
      if (f.type === "choice") {
        return f.options?.includes(value as string)
          ? null
          : "must be one of the fact's options"
      }
      return typeof value === "number" ? null : "must be a number"
    }

    v.facts.forEach((f, i) => {
      if (f.type === "choice" && !f.options) {
        issue(["facts", i, "options"], "options is required for 'choice'.")
        return
      }
      if (f.type === "number") {
        if (f.min === undefined || f.max === undefined || f.min >= f.max) {
          issue(["facts", i], "A number needs min and max, with min below max.")
          return
        }
        if (
          typeof f.value === "number" &&
          (f.value < f.min || f.value > f.max)
        ) {
          issue(["facts", i, "value"], "value must be between min and max.")
        }
      }
      const p = problem(f, f.value)
      if (p) issue(["facts", i, "value"], `value ${p}.`)
    })

    const used = new Set<string>()
    v.checks.forEach((c, i) => {
      if (!outcomes.has(c.outcomeId)) {
        issue(["checks", i, "outcomeId"], "No outcome has this id.")
      }
      c.when.forEach((w, j) => {
        const f = facts.get(w.factId)
        const path = ["checks", i, "when", j]
        if (!f) {
          issue([...path, "factId"], "No fact has this id.")
          return
        }
        used.add(w.factId)
        if (
          f.type !== "number" &&
          (w.is === "at-least" || w.is === "at-most")
        ) {
          issue([...path, "is"], `'${w.is}' needs a number fact.`)
        }
        const p = problem(f, w.value)
        if (p) issue([...path, "value"], `value ${p}.`)
      })
    })
    if (!outcomes.has(v.otherwise.outcomeId)) {
      issue(["otherwise", "outcomeId"], "No outcome has this id.")
    }
    v.facts.forEach((f, i) => {
      if (!used.has(f.id)) {
        issue(
          ["facts", i],
          "No check uses this fact, so changing it does nothing.",
        )
      }
    })
    const reached = new Set([
      v.otherwise.outcomeId,
      ...v.checks.map((c) => c.outcomeId),
    ])
    if (reached.size < 2) {
      issue(["checks"], "The rule must be able to reach at least 2 outcomes.")
    }
  })

export type WhatIfFact = z.infer<typeof whatIfFactSchema>
export type WhatIfOutcome = z.input<typeof whatIfOutcomeSchema>
export type WhatIfSimulatorInput = z.input<typeof whatIfSimulatorSchema>

/** What was on screen: the facts, what the rule said and what was changed. */
export type WhatIfTest = {
  facts: Record<string, boolean | number | string>
  outcomeId: string
  /** Ids of the facts that differ from the real case. Empty: the case itself. */
  changed: string[]
}

/** What the component sends back in mode 'check'. A closed set of actions. */
export type WhatIfSimulatorResult = WhatIfTest & {
  /** Whether the user agrees with the outcome for these facts. */
  action: "right" | "wrong"
}

/** The facts on screen, before (or without) an answer. Never a judgement. */
export type WhatIfSimulatorDraft = WhatIfTest

/** The outcome of the case as it happened. Useful for tests and text replies. */
export function outcomeOfCase(input: WhatIfSimulatorInput) {
  return runRule(
    Object.fromEntries(input.facts.map((f) => [f.id, f.value])),
    input.checks,
    input.otherwise,
  )
}

/** Usage guidance the agent reads before choosing this component. */
export const whatIfSimulatorGuidance = {
  useWhen: [
    "You will apply a rule to a case, and the user should see how the outcome changes when a fact does: 'what if someone had been home?'",
    "You just learned a rule from the user and want to test it with them before using it on other cases.",
  ],
  avoidWhen: [
    "The question is how an amount develops over time: savings, a loan, a backlog. Use run_simulation.",
    "The answer is a number worked out from inputs. Use build_calculator.",
    "Only the date a period counts from changes. Use measure_timeline.",
    "You can't write the rule as conditions on a few facts, or it needs judgement on each case. Talk it through instead.",
  ],
  rules: [
    "Send the rule the way you would apply it. Never state the outcome yourself: the card works it out from the checks.",
    "Order the checks: exceptions first, the general case last, everything else in 'otherwise'.",
    "Include only facts the rule uses, with their real values from the case. Never guess one.",
    "Use 'check' when you need the user's judgement on the rule, 'explore' when they are only curious.",
    "On 'wrong', don't argue and don't guess the fix. Ask what makes those facts different, then test the corrected rule.",
    "On 'right', it is confirmed for those facts only. Don't claim the rule is right in general.",
  ],
} as const

/**
 * Tool definition. Shape-compatible with the Vercel AI SDK `tool()` helper and
 * convertible to JSON Schema with `z.toJSONSchema(whatIfSimulatorSchema)`.
 */
export const whatIfSimulatorTool = {
  name: "test_rule",
  description: [
    "Let the user change the facts of one case and see what a rule would decide, and optionally say whether that outcome is right.",
    `Use when: ${whatIfSimulatorGuidance.useWhen.join(" ")}`,
    `Avoid when: ${whatIfSimulatorGuidance.avoidWhen.join(" ")}`,
    `Rules: ${whatIfSimulatorGuidance.rules.join(" ")}`,
  ].join("\n"),
  inputSchema: whatIfSimulatorSchema,
} as const
