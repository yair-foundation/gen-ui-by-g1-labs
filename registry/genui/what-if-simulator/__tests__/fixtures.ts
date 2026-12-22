import type { WhatIfSimulatorProps } from "../what-if-simulator"
import type { WhatIfSimulatorInput } from "../what-if-simulator.schema"

// Everything here is fictional, invented to test the component.
export const scenarios = {
  claim: {
    data: {
      title: "Leah's holiday home claim",
      rule: "Count 30 days from the day they saw it, unless they could have known sooner.",
      mode: "check",
      facts: [
        {
          id: "home",
          label: "Someone was home",
          type: "yes-no",
          value: false,
        },
        {
          id: "alert",
          label: "Leak alert",
          type: "choice",
          options: ["None", "Not read", "Read"],
          value: "Not read",
        },
        {
          id: "days",
          label: "Reported after she saw it",
          type: "number",
          value: 1,
          min: 0,
          max: 60,
          unit: "days",
        },
      ],
      outcomes: [
        {
          id: "on-time",
          label: "On time",
          tone: "success",
        },
        {
          id: "late",
          label: "Late",
          tone: "destructive",
        },
      ],
      checks: [
        {
          when: [
            {
              factId: "home",
              is: "equal-to",
              value: true,
            },
          ],
          outcomeId: "late",
          because:
            "Someone could see it happen, so the 30 days start at the burst and had run out.",
        },
        {
          when: [
            {
              factId: "alert",
              is: "equal-to",
              value: "Read",
            },
          ],
          outcomeId: "late",
          because:
            "The alert told her that day, so the 30 days start then and had run out.",
        },
        {
          when: [
            {
              factId: "days",
              is: "at-most",
              value: 30,
            },
          ],
          outcomeId: "on-time",
          because:
            "She couldn't have known sooner, and she reported it within 30 days of seeing it.",
        },
      ],
      otherwise: {
        outcomeId: "late",
        because:
          "She couldn't have known sooner, but the report came more than 30 days after she saw it.",
      },
    },
  },
  refund: {
    data: {
      title: "Returning your headphones",
      rule: "Unopened items get a full refund for 14 days. After that, store credit for 30.",
      mode: "explore",
      facts: [
        {
          id: "damaged",
          label: "Arrived damaged",
          type: "yes-no",
          value: false,
        },
        {
          id: "opened",
          label: "Box opened",
          type: "yes-no",
          value: true,
        },
        {
          id: "days",
          label: "Since delivery",
          type: "number",
          value: 12,
          min: 0,
          max: 60,
          unit: "days",
        },
      ],
      outcomes: [
        {
          id: "full",
          label: "Full refund",
          tone: "success",
        },
        {
          id: "credit",
          label: "Store credit",
          tone: "info",
        },
        {
          id: "none",
          label: "No refund",
          tone: "destructive",
        },
      ],
      checks: [
        {
          when: [
            {
              factId: "damaged",
              is: "equal-to",
              value: true,
            },
          ],
          outcomeId: "full",
          because:
            "Damaged items are refunded in full, however long it has been.",
        },
        {
          when: [
            {
              factId: "opened",
              is: "equal-to",
              value: false,
            },
            {
              factId: "days",
              is: "at-most",
              value: 14,
            },
          ],
          outcomeId: "full",
          because: "The box is unopened and you are inside the 14 days.",
        },
        {
          when: [
            {
              factId: "days",
              is: "at-most",
              value: 30,
            },
          ],
          outcomeId: "credit",
          because:
            "A full refund is no longer possible, but you are inside the 30 days for credit.",
        },
      ],
      otherwise: {
        outcomeId: "none",
        because:
          "More than 30 days have passed, so neither a refund nor credit applies.",
      },
    },
  },
} satisfies Record<string, { data: WhatIfSimulatorInput }>

/** The rule in words, one fact at a time, then the rule itself. */
export function frames(data: WhatIfSimulatorInput): WhatIfSimulatorProps[] {
  const { title, rule, mode, facts } = data
  return [
    { status: "streaming" },
    { title, status: "streaming" },
    { title, rule, mode, status: "streaming" },
    ...facts.map(
      (_, i): WhatIfSimulatorProps => ({
        title,
        rule,
        mode,
        facts: facts.slice(0, i + 1),
        status: "streaming",
      }),
    ),
    data,
  ]
}
