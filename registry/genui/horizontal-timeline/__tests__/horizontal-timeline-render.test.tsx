import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"

import {
  HorizontalTimeline,
  type HorizontalTimelineProps,
} from "../horizontal-timeline"
import { frames, scenarios } from "./fixtures"

const decide = scenarios.decide.data as HorizontalTimelineProps
const render = (props: HorizontalTimelineProps) =>
  renderToStaticMarkup(<HorizontalTimeline {...props} />)

describe("horizontal timeline rendering", () => {
  it("renders every streaming frame of every scenario", () => {
    for (const s of Object.values(scenarios)) {
      for (const frame of frames(s.data)) {
        assert.match(
          render(frame as HorizontalTimelineProps),
          /data-slot="horizontal-timeline"/,
        )
      }
    }
  })

  it("survives half-arrived events and rules", () => {
    render({ status: "streaming", events: [{}, { id: "a", date: "2026-0" }] })
    render({
      status: "streaming",
      mode: "explore",
      rule: {},
      events: decide.events,
    })
    render({
      status: "streaming",
      rule: { count: 3 },
      events: [{ id: "a", label: "A", date: "2026-01-02" }],
    })
  })

  it("selects nothing until the user picks, even with a current start", () => {
    const html = render(scenarios.warranty.data as HorizontalTimelineProps)
    assert.doesNotMatch(html, /checked=""/)
    assert.match(html, />Current</)
  })

  it("says the outcome in words", () => {
    const html = render(scenarios.explain.data as HorizontalTimelineProps)
    assert.match(
      html,
      /30 days from Pipe burst ends on Feb 1, 2026\. Reported, Feb 21, 2026: 20 days past the deadline\./,
    )
  })

  it("restores an answer as a record, without controls", () => {
    const chosen = render({
      ...decide,
      result: {
        action: "choose-start",
        eventId: "found",
        startDate: "2026-02-20",
        deadline: "2026-03-22",
        outcome: "on-time",
        days: 29,
      },
    })
    assert.match(chosen, /data-status="decided"/)
    assert.match(chosen, /Discovered, Feb 20/)
    assert.match(chosen, /On time/)
    assert.doesNotMatch(chosen, /<button|<input/)
    assert.match(
      render({ ...decide, result: { action: "unsure" } }),
      /No start chosen/,
    )
  })
})
