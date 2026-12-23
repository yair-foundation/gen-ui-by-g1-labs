import { z } from "zod"

import { hasPhrase } from "./source-comparison-utils"

/**
 * Source Comparison: the agent's contract.
 *
 * Two or three sources that disagree on one point, quoted word for word side
 * by side, with the words that clash marked and what each one means in plain
 * language. Display-only: it shows a conflict, it doesn't settle it.
 */

export const comparedSourceSchema = z.object({
  id: z.string().min(1).describe("Stable identifier."),
  name: z
    .string()
    .min(1)
    .max(48)
    .describe("DATA-BOUND. The document's name, e.g. 'Home policy manual'."),
  locator: z
    .string()
    .max(24)
    .optional()
    .describe("DATA-BOUND. Where in the document, e.g. '§4.2' or 'Page 12'."),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}(-\d{2})?$/, "Use YYYY-MM or YYYY-MM-DD.")
    .optional()
    .describe(
      "DATA-BOUND. When this version took effect or was last updated, as YYYY-MM or YYYY-MM-DD. Shown as month and year.",
    ),
  url: z
    .string()
    .url()
    .refine((u) => /^https?:\/\//i.test(u), "Use an http(s) URL")
    .optional()
    .describe("DATA-BOUND. The exact address you retrieved it from."),
  quote: z
    .string()
    .min(1)
    .max(320)
    .describe(
      "DATA-BOUND. The passage, word for word. One or two sentences, at most 35 words: only the part that disagrees.",
    ),
  phrases: z
    .array(z.string().min(1).max(80))
    .min(1)
    .max(3)
    .describe(
      "The words in this quote that clash with the other sources, copied exactly from `quote`, at most 8 words each, e.g. ['date of loss'].",
    ),
  reading: z
    .string()
    .min(1)
    .max(120)
    .describe(
      "What the quote means for the point, in plain words, e.g. 'Counts from the day of the damage'. Same form for every source. At most 10 words.",
    ),
})

export const sourceComparisonSchema = z
  .object({
    title: z
      .string()
      .max(60)
      .describe("The point they disagree on, in at most 6 words, e.g. 'When the 30 days start'."),
    summary: z
      .string()
      .max(60)
      .optional()
      .describe("One line under the title, only if the title needs it. At most 6 words."),
    sources: z
      .array(comparedSourceSchema)
      .min(2)
      .max(3)
      .describe("DATA-BOUND. 2 or 3 sources you retrieved."),
    effect: z
      .string()
      .max(240)
      .optional()
      .describe(
        "What the disagreement changes in the case at hand, e.g. 'Leah's claim is late by the manual and on time by the handbook.' Leave it out if you don't know. At most 20 words.",
      ),
  })
  .superRefine((v, ctx) => {
    if (new Set(v.sources.map((s) => s.id)).size !== v.sources.length) {
      ctx.addIssue({
        code: "custom",
        path: ["sources"],
        message: "Every source needs its own id.",
      })
    }
    v.sources.forEach((s, i) => {
      s.phrases.forEach((p, j) => {
        if (!hasPhrase(s.quote, p)) {
          ctx.addIssue({
            code: "custom",
            path: ["sources", i, "phrases", j],
            message: "Copy the phrase exactly as it appears in quote.",
          })
        }
      })
    })
  })

export type ComparedSource = z.infer<typeof comparedSourceSchema>
export type SourceComparisonInput = z.infer<typeof sourceComparisonSchema>

/** Usage guidance the agent reads before choosing this component. */
export const sourceComparisonGuidance = {
  useWhen: [
    "Two or three documents you retrieved say different things about the same point, and the exact wording matters: a policy against a handbook, a contract against an email, two versions of a rule.",
    "The user asks where two sources contradict each other, or why you can't give one answer.",
  ],
  avoidWhen: [
    "You are comparing products, plans or options across several criteria. Use compare_options.",
    "The sources agree, or you only need to back up a claim. Use answer_with_sources.",
    "You need the user to choose between the readings. Use fork_decision, after this if they haven't seen the wording.",
    "You haven't retrieved the text itself. Never quote from memory.",
  ],
  rules: [
    "Quote word for word, and keep each quote to the sentence that disagrees.",
    "Mark only the words that clash, not the whole sentence.",
    "Write each reading in the same form, so the difference stands out: 'Counts from the loss' and 'Counts from the discovery'.",
    "Don't say which source is right here, and don't put the older or weaker one first to hint at it. If one source overrides the other by its own terms, say so in text with the clause that says it.",
  ],
} as const

/**
 * Tool definition. Shape-compatible with the Vercel AI SDK `tool()` helper and
 * convertible to JSON Schema with `z.toJSONSchema(sourceComparisonSchema)`.
 */
export const sourceComparisonTool = {
  name: "compare_sources",
  description: [
    "Show two or three sources that disagree on one point, quoted side by side with the clashing words marked and what each one means.",
    `Use when: ${sourceComparisonGuidance.useWhen.join(" ")}`,
    `Avoid when: ${sourceComparisonGuidance.avoidWhen.join(" ")}`,
    `Rules: ${sourceComparisonGuidance.rules.join(" ")}`,
  ].join("\n"),
  inputSchema: sourceComparisonSchema,
} as const
