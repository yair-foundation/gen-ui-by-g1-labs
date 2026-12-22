import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"

import { EvidenceTrail, type EvidenceTrailProps } from "../evidence-trail"
import {
  type EvidenceTrailInput,
  evidenceTrailSchema,
} from "../evidence-trail.schema"
import { frames, scenarios } from "./fixtures"

const alert = scenarios.alert.data as EvidenceTrailInput
const render = (props: EvidenceTrailProps) =>
  renderToStaticMarkup(<EvidenceTrail {...props} />)

describe("evidence trail schema", () => {
  const paths = (v: unknown) => {
    const r = evidenceTrailSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."))
  }
  const [sent, delivered, read] = alert.steps
  it("accepts every demo scenario", () => {
    for (const s of Object.values(scenarios))
      assert.deepEqual(paths(s.data), [])
  })
  it("wants a source behind anything it calls known or ruled out", () => {
    for (const state of ["known", "ruled-out"]) {
      assert.deepEqual(
        paths({
          ...alert,
          steps: [{ ...sent, state, source: undefined }, read],
        }),
        ["steps.0.source"],
      )
    }
  })
  it("rejects a source on an unknown step", () => {
    assert.deepEqual(
      paths({
        ...alert,
        steps: [sent, { ...read, source: { name: "App log" } }],
      }),
      ["steps.1.source"],
    )
  })
  it("rejects a trail with no gap, repeated ids and unsafe links", () => {
    assert.deepEqual(paths({ ...alert, steps: [sent, delivered] }), ["steps"])
    assert.deepEqual(
      paths({ ...alert, steps: [sent, { ...read, id: sent.id }] }),
      ["steps"],
    )
    assert.ok(
      paths({
        ...alert,
        steps: [
          { ...sent, source: { name: "Log", url: "javascript:alert(1)" } },
          read,
        ],
      }).includes("steps.0.source.url"),
    )
  })
})

describe("evidence trail rendering", () => {
  it("renders every streaming frame, and half-arrived steps", () => {
    for (const s of Object.values(scenarios)) {
      for (const f of frames(s.data)) {
        assert.match(
          render(f as EvidenceTrailProps),
          /data-slot="evidence-trail"/,
        )
      }
    }
    render({ status: "streaming", steps: [{}, { id: "a", label: "A" }] })
  })
  it("says every state in words", () => {
    const html = render(scenarios.parcel.data as EvidenceTrailProps)
    assert.match(html, />Known</)
    assert.match(html, />Didn(&#x27;|')t happen</)
    assert.match(html, />Not known</)
  })
  it("holds the finding back until the trail is complete", () => {
    assert.doesNotMatch(
      render({ ...alert, status: "streaming" }),
      /Nothing shows/,
    )
    assert.match(render(alert), /Nothing shows/)
  })
})
