import { z } from "zod"

/**
 * Decision Fork: the agent's contract.
 *
 * One question that can go two or three ways, with what follows from each
 * way shown before the user picks one. For a judgement the agent can't make:
 * how to read a rule, which principle wins.
 */

export const decisionPathSchema = z.object({
  id: z.string().min(1).describe("Stable identifier. Returned in the result."),
  label: z
    .string()
    .min(1)
    .max(32)
    .describe("The path in 1 to 4 words, e.g. 'By household'."),
  meaning: z
    .string()
    .max(180)
    .optional()
    .describe("What choosing it means, in one plain sentence. At most 15 words."),
  effects: z
    .array(z.string().min(1).max(160))
    .min(1)
    .max(3)
    .describe(
      "What follows from this path, one fact each, at most 12 words per fact. Cover the same points in the same order on every path. Numbers and names are DATA-BOUND.",
    ),
  outcome: z
    .object({
      label: z
        .string()
        .min(1)
        .max(24)
        .describe("The result for the case at hand, in 1 or 2 words, e.g. 'Refund due'."),
      tone: z
        .enum(["success", "warning", "destructive", "info"])
        .default("info")
        .describe(
          "'info' unless the result is plainly good or bad for the user. Never use tone to favour a path.",
        ),
    })
    .optional()
    .describe("Give one on every path or on none."),
})

export const decisionForkSchema = z
  .object({
    title: z
      .string()
      .max(60)
      .describe(
        "What the decision is about, in at most 6 words, e.g. 'One discount per customer'.",
      ),
    question: z
      .string()
      .min(1)
      .max(180)
      .describe(
        "The question that splits the paths, neutral, e.g. 'Who counts as one customer?' At most 15 words.",
      ),
    paths: z
      .array(decisionPathSchema)
      .min(2)
      .max(3)
      .describe("2 or 3 paths that can't both be true."),
    currentId: z
      .string()
      .optional()
      .describe(
        "The path followed today, if there is one. Tagged as current, never preselected.",
      ),
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message })
    const ids = new Set(v.paths.map((p) => p.id))
    if (ids.size !== v.paths.length) {
      issue(["paths"], "Every path needs its own id.")
    }
    if (v.currentId && !ids.has(v.currentId)) {
      issue(["currentId"], "currentId must be the id of one of the paths.")
    }
    const withOutcome = v.paths.filter((p) => p.outcome).length
    if (withOutcome > 0 && withOutcome < v.paths.length) {
      issue(["paths"], "Give an outcome on every path or on none.")
    }
  })

export type DecisionPath = z.input<typeof decisionPathSchema>
export type DecisionForkInput = z.input<typeof decisionForkSchema>

/** What the component sends back. A closed set of actions. */
export type DecisionForkResult =
  | { action: "choose"; pathId: string }
  /** The user can't tell. Don't pick for them: ask what would settle it. */
  | { action: "unsure" }

/** A path picked but not confirmed. Never a decision. */
export type DecisionForkDraft = { action: "choose"; pathId: string }

/** Usage guidance the agent reads before choosing this component. */
export const decisionForkGuidance = {
  useWhen: [
    "One question can fairly be read two or three ways, the answer changes what happens next, and the user should see what follows from each before choosing: how to read a rule, which principle wins, who it covers.",
    "You have worked out the consequences of each path and only the user has the authority or the judgement to pick.",
  ],
  avoidWhen: [
    "The options need no consequences to choose between, or you have several separate questions. Use ask_questions.",
    "The question is which dated event a period counts from. Use measure_timeline: it shows the dates and works out the deadline.",
    "The options are products, plans or vendors with specs. Use compare_options.",
    "You have a clear recommendation and only need approval. Use request_approval.",
    "You can settle it yourself from data or from an earlier answer.",
  ],
  rules: [
    "One fork at a time. Ask the next one after the answer.",
    "Stay neutral: don't recommend a path, and give each the same number of effects about the same points.",
    "Effects must be true and checked. Copy numbers from a tool result; leave out what you don't know.",
    "On 'choose', restate the choice as the rule you will apply before you apply it to other cases.",
    "On 'unsure', don't choose for the user. Ask what information would settle it.",
  ],
} as const

/**
 * Tool definition. Shape-compatible with the Vercel AI SDK `tool()` helper and
 * convertible to JSON Schema with `z.toJSONSchema(decisionForkSchema)`.
 */
export const decisionForkTool = {
  name: "fork_decision",
  description: [
    "Ask the user to choose between 2 or 3 readings of one question, showing what follows from each before they pick.",
    `Use when: ${decisionForkGuidance.useWhen.join(" ")}`,
    `Avoid when: ${decisionForkGuidance.avoidWhen.join(" ")}`,
    `Rules: ${decisionForkGuidance.rules.join(" ")}`,
  ].join("\n"),
  inputSchema: decisionForkSchema,
} as const
