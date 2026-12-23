import { z } from "zod"

import { dayNumber } from "./horizontal-timeline-utils"

/**
 * Horizontal Timeline: the agent's contract.
 *
 * Dated events on a horizontal axis with the time between them, and
 * optionally a rule that counts a period from one event to a deadline. The
 * component does every date calculation. The user can move where the period
 * starts, to see what changes or to decide it for the agent.
 */

export const horizontalTimelineEventSchema = z.object({
  id: z.string().min(1).describe("Stable identifier. Returned in the result."),
  date: z
    .string()
    .refine((v) => dayNumber(v) !== null, "Use a real date as YYYY-MM-DD.")
    .describe(
      "DATA-BOUND. The day it happened as YYYY-MM-DD, copied from the record. Drop any time of day.",
    ),
  label: z
    .string()
    .min(1)
    .max(32)
    .describe("What happened, in 1 to 3 words, e.g. 'Pipe burst'."),
  detail: z
    .string()
    .max(120)
    .optional()
    .describe(
      "One short fact shown under the label, only when the user needs it. At most 10 words.",
    ),
})

export const horizontalTimelineRuleSchema = z.object({
  count: z
    .number()
    .int()
    .min(1)
    .max(3650)
    .describe("DATA-BOUND. Length of the period, e.g. 30."),
  unit: z
    .enum(["days", "weeks", "months"])
    .default("days")
    .describe(
      "Calendar days, weeks or months. Working days aren't supported: say so in text instead.",
    ),
  startId: z
    .string()
    .optional()
    .describe(
      "Event the period is counted from today. In mode 'decide', leave it out when nothing is settled; when given it is tagged as the current start and is not preselected.",
    ),
  endId: z
    .string()
    .describe(
      "Event that has to happen before the period runs out, e.g. the report.",
    ),
})

export const horizontalTimelineSchema = z
  .object({
    title: z
      .string()
      .max(60)
      .describe("What the events belong to, in at most 6 words, e.g. 'Holiday home claim'."),
    mode: z
      .enum(["show", "explore", "decide"])
      .default("show")
      .describe(
        "'show' explains and is read-only. 'explore' lets the user move the start and see the outcome change; nothing is decided. 'decide' asks the user which event starts the period and waits for the answer.",
      ),
    question: z
      .string()
      .max(180)
      .optional()
      .describe(
        "Required in mode 'decide': the question to the user, e.g. 'Where should the 30 days begin?' At most 15 words.",
      ),
    rule: horizontalTimelineRuleSchema
      .optional()
      .describe(
        "A period with a deadline. Leave it out to show only the events. Required in modes 'explore' and 'decide'. Never send the deadline or the days late: the card works them out.",
      ),
    startOptions: z
      .array(z.string())
      .min(2)
      .max(5)
      .optional()
      .describe(
        "Event ids the user may count from. Default: every event before rule.endId.",
      ),
    events: z
      .array(horizontalTimelineEventSchema)
      .min(2)
      .max(6)
      .describe("DATA-BOUND. 2 to 6 dated events from a tool result."),
  })
  .superRefine((v, ctx) => {
    const issue = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: "custom", path, message })
    const byId = new Map(v.events.map((e) => [e.id, dayNumber(e.date)]))
    if (byId.size !== v.events.length) {
      issue(["events"], "Every event needs its own id.")
    }
    if (v.mode !== "show" && !v.rule) {
      issue(["rule"], `rule is required in mode '${v.mode}'.`)
    }
    if (v.mode === "decide" && !v.question) {
      issue(["question"], "question is required in mode 'decide'.")
    }
    if (!v.rule) return
    const end = byId.get(v.rule.endId)
    if (end === undefined) {
      issue(["rule", "endId"], "endId must be the id of one of the events.")
    }
    if (v.mode !== "decide" && !v.rule.startId) {
      issue(["rule", "startId"], `startId is required in mode '${v.mode}'.`)
    }
    const canStart = (id: string) => {
      const day = byId.get(id)
      return (
        id !== v.rule?.endId &&
        typeof day === "number" &&
        (typeof end !== "number" || day <= end)
      )
    }
    if (v.rule.startId && !canStart(v.rule.startId)) {
      issue(
        ["rule", "startId"],
        "startId must be another event, on or before endId's date.",
      )
    }
    v.startOptions?.forEach((id, i) => {
      if (!canStart(id)) {
        issue(
          ["startOptions", i],
          "Each start option must be another event, on or before endId's date.",
        )
      }
    })
    if (
      v.mode !== "show" &&
      !v.startOptions &&
      v.events.filter((e) => canStart(e.id)).length < 2
    ) {
      issue(["events"], "The user needs at least 2 events to choose between.")
    }
  })

export type HorizontalTimelineEvent = z.infer<
  typeof horizontalTimelineEventSchema
>
export type HorizontalTimelineRule = z.input<
  typeof horizontalTimelineRuleSchema
>
export type HorizontalTimelineInput = z.input<typeof horizontalTimelineSchema>
export type HorizontalTimelineMode = NonNullable<
  HorizontalTimelineInput["mode"]
>

/** The start the user chose, with what follows from it. Days are YYYY-MM-DD. */
export type HorizontalTimelineChoice = {
  action: "choose-start"
  eventId: string
  startDate: string
  deadline: string
  outcome: "on-time" | "late"
  /** Days past the deadline when late, days to spare when on time. */
  days: number
}

/** What the component sends back in mode 'decide'. A closed set of actions. */
export type HorizontalTimelineResult =
  | HorizontalTimelineChoice
  /** The user can't tell. Don't pick for them: ask what would settle it. */
  | { action: "unsure" }

/** A start picked but not confirmed (or explored). Never a decision. */
export type HorizontalTimelineDraft = HorizontalTimelineChoice

/** Usage guidance the agent reads before choosing this component. */
export const horizontalTimelineGuidance = {
  useWhen: [
    "The time between a few dated events is the point: how long passed from the cause to the report, or whether something happened within its period.",
    "You need the user to decide which event starts a period (a reporting window, a warranty, a notice period), and the answer changes the outcome.",
    "The user asks what would change if the period were counted from another event.",
  ],
  avoidWhen: [
    "It's a log or a status history: a shipment, an incident, more than 6 events, or events with no exact date. Use show_timeline.",
    "The question is one date or one count, such as 'when is it due?'. Say it in a sentence.",
    "The choice isn't between dated events. Use fork_decision, or ask_questions when nothing follows from the options.",
    "The period is in working days or depends on public holidays. The card counts calendar time only.",
  ],
  rules: [
    "Copy every date from a tool result. Never estimate one.",
    "Send only the events that matter to the point, 2 to 4 when you can.",
    "Never work out the deadline, the days between or the days late yourself, and don't state them before the card does: it calculates them.",
    "Use 'decide' only when the user's answer changes what you do next. Ask one neutral question, and don't hint at the answer in the title or question.",
    "After 'choose-start', use the returned event and outcome. Say which rule you will apply before you apply it to other cases.",
    "On 'unsure', don't choose for the user. Ask what information would settle it.",
  ],
} as const

/**
 * Tool definition. Shape-compatible with the Vercel AI SDK `tool()` helper and
 * convertible to JSON Schema with `z.toJSONSchema(horizontalTimelineSchema)`.
 */
export const horizontalTimelineTool = {
  name: "measure_timeline",
  description: [
    "Show a few dated events on a horizontal axis with the time between them, and optionally a period counted from one event to a deadline. The user can move the start to see the outcome change, or decide it for you.",
    `Use when: ${horizontalTimelineGuidance.useWhen.join(" ")}`,
    `Avoid when: ${horizontalTimelineGuidance.avoidWhen.join(" ")}`,
    `Rules: ${horizontalTimelineGuidance.rules.join(" ")}`,
  ].join("\n"),
  inputSchema: horizontalTimelineSchema,
} as const
