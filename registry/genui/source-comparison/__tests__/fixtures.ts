import type { SourceComparisonProps } from "../source-comparison"
import type { SourceComparisonInput } from "../source-comparison.schema"

// Everything here is fictional, invented to test the component.
export const scenarios = {
  claim: {
    data: {
      title: "When the 30 days start",
      sources: [
        {
          id: "manual",
          name: "Home policy manual",
          locator: "§4.2",
          date: "2024-03",
          quote:
            "A claim must be reported to the insurer within 30 calendar days of the date of loss.",
          phrases: ["the date of loss"],
          reading: "Counts from the day of the damage",
        },
        {
          id: "handbook",
          name: "Claims handbook",
          locator: "Page 12",
          date: "2025-09",
          quote:
            "Accept the report if the customer contacts us within 30 days of becoming aware of the damage.",
          phrases: ["becoming aware of the damage"],
          reading: "Counts from the day they found out",
        },
      ],
      effect: "Leah's claim is late by the manual and on time by the handbook.",
    },
  },
  leave: {
    data: {
      title: "Carrying over unused vacation",
      sources: [
        {
          id: "contract",
          name: "Your contract",
          locator: "Clause 9",
          date: "2023-05-02",
          quote:
            "Vacation not taken by December 31 lapses without compensation.",
          phrases: ["lapses"],
          reading: "Nothing carries over",
        },
        {
          id: "policy",
          name: "Leave policy",
          locator: "§3",
          date: "2025-01",
          url: "https://people.example/leave-policy",
          quote:
            "Up to five unused days may be carried over and used by March 31.",
          phrases: ["Up to five unused days", "by March 31"],
          reading: "Five days carry over, until March",
        },
        {
          id: "email",
          name: "Email from HR",
          date: "2025-11-14",
          quote: "This year everyone can bring their remaining days with them.",
          phrases: ["their remaining days"],
          reading: "Every day carries over",
        },
      ],
      effect: "You have 8 days left, so the answer is 0, 5 or 8.",
    },
  },
} satisfies Record<string, { data: SourceComparisonInput }>

/** The title, then one source at a time, then what it changes. */
export function frames(data: SourceComparisonInput): SourceComparisonProps[] {
  const { title, summary, sources } = data
  return [
    { status: "streaming" },
    { title, summary, status: "streaming" },
    ...sources.map(
      (_, i): SourceComparisonProps => ({
        title,
        summary,
        sources: sources.slice(0, i + 1),
        status: "streaming",
      }),
    ),
    data,
  ]
}
