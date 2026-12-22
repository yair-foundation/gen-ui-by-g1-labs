import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"

import { DecisionFork, type DecisionForkProps } from "../decision-fork"
import {
  type DecisionForkInput,
  decisionForkSchema,
} from "../decision-fork.schema"
import { frames, scenarios } from "./fixtures"

const knew = scenarios.knew.data as DecisionForkInput
const render = (props: DecisionForkProps) =>
  renderToStaticMarkup(<DecisionFork {...props} />)

describe("decision fork schema", () => {
  const paths = (v: unknown) => {
    const r = decisionForkSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."))
  }
  it("accepts every demo scenario", () => {
    for (const s of Object.values(scenarios))
      assert.deepEqual(paths(s.data), [])
  })
  it("takes a meaning as long as models write it", () => {
    // A sentence a model wrote: 97 characters.
    const meaning =
      "A warning that reached the customer's device counts as knowing, even if nobody shows it was read."
    const [a, b] = knew.paths
    assert.deepEqual(paths({ ...knew, paths: [{ ...a, meaning }, b] }), [])
    assert.deepEqual(
      paths({ ...knew, paths: [{ ...a, meaning: "x".repeat(181) }, b] }),
      ["paths.0.meaning"],
    )
  })
  it("needs two paths with their own ids", () => {
    const [a, b] = knew.paths
    assert.deepEqual(paths({ ...knew, paths: [a] }), ["paths"])
    assert.deepEqual(paths({ ...knew, paths: [a, { ...b, id: a.id }] }), [
      "paths",
    ])
  })
  it("wants an outcome on every path or on none", () => {
    const [a, b] = knew.paths
    assert.deepEqual(
      paths({ ...knew, paths: [a, { ...b, outcome: undefined }] }),
      ["paths"],
    )
    assert.deepEqual(
      paths({
        ...knew,
        paths: [a, b].map((p) => ({ ...p, outcome: undefined })),
      }),
      [],
    )
  })
  it("rejects a current path that doesn't exist, and a path with no effect", () => {
    const [a, b] = knew.paths
    assert.deepEqual(paths({ ...knew, currentId: "nope" }), ["currentId"])
    assert.deepEqual(paths({ ...knew, paths: [a, { ...b, effects: [] }] }), [
      "paths.1.effects",
    ])
  })
})

describe("decision fork rendering", () => {
  it("renders every streaming frame, and half-arrived paths", () => {
    for (const s of Object.values(scenarios)) {
      for (const f of frames(s.data)) {
        assert.match(
          render(f as DecisionForkProps),
          /data-slot="decision-fork"/,
        )
      }
    }
    render({ status: "streaming", paths: [{}, { id: "a", label: "A" }] })
  })
  it("selects nothing until the user picks, even with a current path", () => {
    const html = render(scenarios.customer.data as DecisionForkProps)
    assert.doesNotMatch(html, /checked=""/)
    assert.match(html, />Current</)
  })
  it("restores an answer as a record, without controls", () => {
    const chosen = render({
      ...knew,
      result: { action: "choose", pathId: "saw" },
    })
    assert.match(chosen, /data-status="decided"/)
    assert.match(chosen, /When she saw the damage/)
    assert.match(chosen, /On time/)
    assert.doesNotMatch(chosen, /<button|<input/)
    assert.match(
      render({ ...knew, result: { action: "unsure" } }),
      /No path chosen/,
    )
  })
})
