import type { HorizontalTimelineProps } from "../horizontal-timeline"
import type { HorizontalTimelineInput } from "../horizontal-timeline.schema"

// Everything here is fictional, invented to test the component.
export const scenarios = {
  decide: {
    data: {
      title: "Leah's holiday home claim",
      events: [
        {
          id: "burst",
          date: "2026-01-02",
          label: "Pipe burst",
        },
        {
          id: "found",
          date: "2026-02-20",
          label: "Discovered",
        },
        {
          id: "report",
          date: "2026-02-21",
          label: "Reported",
        },
      ],
      mode: "decide",
      question: "Where should the 30 days begin?",
      rule: {
        count: 30,
        unit: "days",
        endId: "report",
      },
    },
  },
  narrative: {
    data: {
      title: "Leah's holiday home claim",
      events: [
        {
          id: "burst",
          date: "2026-01-02",
          label: "Pipe burst",
        },
        {
          id: "found",
          date: "2026-02-20",
          label: "Discovered",
        },
        {
          id: "report",
          date: "2026-02-21",
          label: "Reported",
        },
      ],
      mode: "show",
    },
  },
  explain: {
    data: {
      title: "Leah's holiday home claim",
      events: [
        {
          id: "burst",
          date: "2026-01-02",
          label: "Pipe burst",
        },
        {
          id: "found",
          date: "2026-02-20",
          label: "Discovered",
        },
        {
          id: "report",
          date: "2026-02-21",
          label: "Reported",
        },
      ],
      mode: "show",
      rule: {
        count: 30,
        unit: "days",
        startId: "burst",
        endId: "report",
      },
    },
  },
  explore: {
    data: {
      title: "Leah's holiday home claim",
      events: [
        {
          id: "burst",
          date: "2026-01-02",
          label: "Pipe burst",
        },
        {
          id: "found",
          date: "2026-02-20",
          label: "Discovered",
        },
        {
          id: "report",
          date: "2026-02-21",
          label: "Reported",
        },
      ],
      mode: "explore",
      rule: {
        count: 30,
        unit: "days",
        startId: "burst",
        endId: "report",
      },
    },
  },
  warranty: {
    data: {
      title: "Dishwasher warranty",
      mode: "decide",
      question: "Which date does your warranty card name?",
      rule: {
        count: 24,
        unit: "months",
        startId: "ordered",
        endId: "fault",
      },
      events: [
        {
          id: "ordered",
          date: "2024-10-28",
          label: "Ordered",
        },
        {
          id: "delivered",
          date: "2024-11-19",
          label: "Delivered",
        },
        {
          id: "installed",
          date: "2024-12-03",
          label: "Installed",
        },
        {
          id: "fault",
          date: "2026-11-24",
          label: "Stopped working",
          detail: "Error E15",
        },
      ],
    },
  },
} satisfies Record<string, { data: HorizontalTimelineInput }>

/** A finished payload replayed the way it arrives from a streaming tool call. */
export function frames(
  data: HorizontalTimelineInput,
): HorizontalTimelineProps[] {
  const { events, ...head } = data
  return [
    { status: "streaming" },
    { title: data.title, status: "streaming" },
    ...events.map(
      (_, i): HorizontalTimelineProps => ({
        ...head,
        events: events.slice(0, i),
        status: "streaming",
      }),
    ),
    data,
  ]
}
