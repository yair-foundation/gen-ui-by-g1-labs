import type { DecisionForkProps } from "../decision-fork"
import type { DecisionForkInput } from "../decision-fork.schema"

// Everything here is fictional, invented to test the component.
export const scenarios = {
  knew: {
    data: {
      title: "What counts as knowing",
      question: "When did Leah know about the leak?",
      paths: [
        {
          id: "received",
          label: "When the alert arrived",
          meaning: "A delivered alert counts, read or not.",
          effects: [
            "The 30 days start on January 2",
            "Her report came 20 days after they ended",
            "Customers must keep an eye on their alerts",
          ],
          outcome: {
            label: "Late",
            tone: "destructive",
          },
        },
        {
          id: "saw",
          label: "When she saw the damage",
          meaning: "Only what she actually saw counts.",
          effects: [
            "The 30 days start on February 20",
            "Her report came 29 days before they ended",
            "We need proof of when a customer saw it",
          ],
          outcome: {
            label: "On time",
            tone: "success",
          },
        },
      ],
    },
  },
  customer: {
    data: {
      title: "One welcome discount per customer",
      question: "Who counts as one customer?",
      currentId: "email",
      paths: [
        {
          id: "email",
          label: "Each email",
          effects: ["Both orders keep it", "Easy to claim twice"],
          outcome: {
            label: "Allowed",
          },
        },
        {
          id: "person",
          label: "Each person",
          effects: ["Both orders keep it", "Needs a name check"],
          outcome: {
            label: "Allowed",
          },
        },
        {
          id: "home",
          label: "Each household",
          effects: ["The second order loses $15", "Flatmates share one"],
          outcome: {
            label: "Not allowed",
          },
        },
      ],
    },
  },
} satisfies Record<string, { data: DecisionForkInput }>

/** The question first, then one path at a time. */
export function frames(data: DecisionForkInput): DecisionForkProps[] {
  const { paths, ...head } = data
  return [
    { status: "streaming" },
    { title: data.title, status: "streaming" },
    { ...head, status: "streaming" },
    ...paths.map(
      (_, i): DecisionForkProps => ({
        ...head,
        paths: paths.slice(0, i + 1),
        status: "streaming",
      }),
    ),
    data,
  ]
}
