import { z } from "zod"

/**
 * Evidence Trail: the agent's contract.
 *
 * A chain of steps that would answer a question, each marked by what the
 * evidence shows: it happened, it didn't, or nobody knows. The point is where
 * the evidence stops. Display-only.
 */

export const evidenceSourceSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(36)
    .describe("DATA-BOUND. Where it is recorded, e.g. 'Sensor log'."),
  url: z
    .string()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), "Use an http(s) URL")
    .optional()
    .describe("DATA-BOUND. The exact address you retrieved."),
})

export const evidenceStepSchema = z.object({
  id: z.string().min(1).describe("Stable identifier."),
  label: z
    .string()
    .min(1)
    .max(28)
    .describe("The step in 1 to 4 words, e.g. 'Alert delivered'."),
  state: z
    .enum(["known", "ruled-out", "unknown"])
    .describe(
      "'known': a source shows it happened. 'ruled-out': a source shows it didn't. 'unknown': you looked and nothing shows either way.",
    ),
  detail: z
    .string()
    .max(160)
    .optional()
    .describe(
      "One short fact: the time it happened, or why it can't be known, e.g. 'The app doesn't record opens'. At most 12 words.",
    ),
  source: evidenceSourceSchema
    .optional()
    .describe("Required for 'known' and 'ruled-out'. Leave out for 'unknown'."),
})

export const evidenceTrailSchema = z
  .object({
    title: z
      .string()
      .max(60)
      .describe("What the evidence is about, in at most 6 words, e.g. 'The leak alert'."),
    question: z
      .string()
      .max(90)
      .optional()
      .describe(
        "What the chain should answer, e.g. 'Did Leah know before February 20?' At most 10 words.",
      ),
    steps: z
      .array(evidenceStepSchema)
      .min(2)
      .max(5)
      .describe(
        "The links in order, each one needed for the next. Include the ones you couldn't establish.",
      ),
    finding: z
      .string()
      .max(280)
      .describe(
        "What can be said and what can't, no stronger than the weakest step, e.g. 'The alert reached her phone. Nothing shows she read it.' At most 22 words.",
      ),
  })
  .superRefine((v, ctx) => {
    if (new Set(v.steps.map((s) => s.id)).size !== v.steps.length) {
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message: "Every step needs its own id.",
      })
    }
    v.steps.forEach((s, i) => {
      if (s.state !== "unknown" && !s.source) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", i, "source"],
          message: `A '${s.state}' step needs the source that shows it. Without one it is 'unknown'.`,
        })
      }
      if (s.state === "unknown" && s.source) {
        ctx.addIssue({
          code: "custom",
          path: ["steps", i, "source"],
          message:
            "An 'unknown' step has no source. Say where you looked in detail.",
        })
      }
    })
    if (v.steps.every((s) => s.state === "known")) {
      ctx.addIssue({
        code: "custom",
        path: ["steps"],
        message:
          "Every step is known, so there is no gap to show. Use show_timeline or say it in a sentence.",
      })
    }
  })

export type EvidenceSource = z.infer<typeof evidenceSourceSchema>
export type EvidenceStep = z.infer<typeof evidenceStepSchema>
export type EvidenceState = EvidenceStep["state"]
export type EvidenceTrailInput = z.infer<typeof evidenceTrailSchema>

/** Usage guidance the agent reads before choosing this component. */
export const evidenceTrailGuidance = {
  useWhen: [
    "A conclusion depends on a chain of steps and the evidence stops partway: the alert was sent and delivered, but was it read?",
    "The user asks what you actually know, how you know it, or what is missing before they decide.",
  ],
  avoidWhen: [
    "Every step is established and the order or timing is the point. Use show_timeline.",
    "You want to list the guesses your own answer rests on. Use show_assumptions.",
    "You want to show the searches and tool calls you made. Use show_activity.",
    "You are backing up separate claims with links. Use answer_with_sources.",
  ],
  rules: [
    "Mark a step 'known' or 'ruled-out' only when a source you retrieved shows it. Everything else is 'unknown', however likely.",
    "Nothing found is not 'ruled-out'. Use 'ruled-out' only when a source shows it didn't happen.",
    "Someone's own account shows what they said, not what happened. Put it in detail ('Leah says she didn't see it') and leave the step 'unknown'.",
    "Keep the finding no stronger than the weakest step, and never decide the open step for the user.",
    "If the user could fill the gap, ask for it in text after the card.",
  ],
} as const

/**
 * Tool definition. Shape-compatible with the Vercel AI SDK `tool()` helper and
 * convertible to JSON Schema with `z.toJSONSchema(evidenceTrailSchema)`.
 */
export const evidenceTrailTool = {
  name: "show_evidence",
  description: [
    "Show a chain of steps with what the evidence establishes, rules out or leaves unknown, so the user sees where it stops.",
    `Use when: ${evidenceTrailGuidance.useWhen.join(" ")}`,
    `Avoid when: ${evidenceTrailGuidance.avoidWhen.join(" ")}`,
    `Rules: ${evidenceTrailGuidance.rules.join(" ")}`,
  ].join("\n"),
  inputSchema: evidenceTrailSchema,
} as const
