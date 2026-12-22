import type { EvidenceTrailProps } from "../evidence-trail"
import type { EvidenceTrailInput } from "../evidence-trail.schema"

// Everything here is fictional, invented to test the component.
export const scenarios = {
  alert: {
    data: {
      title: "The leak alert",
      question: "Did Leah know before February 20?",
      steps: [
        {
          id: "sent",
          label: "Alert sent",
          state: "known",
          detail: "January 2, 03:14",
          source: {
            name: "Alarm log",
          },
        },
        {
          id: "delivered",
          label: "Delivered to her phone",
          state: "known",
          detail: "January 2, 03:14",
          source: {
            name: "Push receipt",
          },
        },
        {
          id: "read",
          label: "Alert read",
          state: "unknown",
          detail: "The app doesn't record opens",
        },
      ],
      finding:
        "The alert reached her phone. Nothing shows whether she read it.",
    },
  },
  parcel: {
    data: {
      title: "The missing parcel",
      question: "Did the customer receive it?",
      steps: [
        {
          id: "packed",
          label: "Packed",
          state: "known",
          detail: "4 items, 2.1 kg",
          source: {
            name: "Warehouse scan",
          },
        },
        {
          id: "out",
          label: "Out for delivery",
          state: "known",
          detail: "November 6, 08:05",
          source: {
            name: "Courier tracking",
            url: "https://courier.example/track/8841",
          },
        },
        {
          id: "signed",
          label: "Signed for",
          state: "ruled-out",
          detail: "Marked as left at the door",
          source: {
            name: "Courier tracking",
            url: "https://courier.example/track/8841",
          },
        },
        {
          id: "received",
          label: "Received",
          state: "unknown",
          detail: "No photo of the door was taken",
        },
      ],
      finding:
        "It was marked as left at the door, unsigned. Nothing shows the customer received it.",
    },
  },
} satisfies Record<string, { data: EvidenceTrailInput }>

/** The question, one step at a time, then the finding. */
export function frames(data: EvidenceTrailInput): EvidenceTrailProps[] {
  const { title, question, steps } = data
  return [
    { status: "streaming" },
    { title, question, status: "streaming" },
    ...steps.map(
      (_, i): EvidenceTrailProps => ({
        title,
        question,
        steps: steps.slice(0, i + 1),
        status: "streaming",
      }),
    ),
    data,
  ]
}
