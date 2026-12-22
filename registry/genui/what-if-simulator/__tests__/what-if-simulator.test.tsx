import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"

import {
  WhatIfSimulator,
  type WhatIfSimulatorProps,
} from "../what-if-simulator"
import {
  type Check,
  changedFacts,
  formatFact,
  holds,
  runRule,
} from "../what-if-simulator-utils"
import {
  type WhatIfSimulatorInput,
  outcomeOfCase,
  whatIfSimulatorSchema,
} from "../what-if-simulator.schema"
import { frames, scenarios } from "./fixtures"

const claim = scenarios.claim.data as WhatIfSimulatorInput
const refund = scenarios.refund.data as WhatIfSimulatorInput
const render = (props: WhatIfSimulatorProps) =>
  renderToStaticMarkup(<WhatIfSimulator {...props} />)

describe("rule length", () => {
  const ok = (rule: string) =>
    whatIfSimulatorSchema.safeParse({ ...claim, rule }).success
  it("takes a rule as long as models write it", () => {
    // Rules models wrote: 108 to 133 characters.
    for (const rule of [
      "Count 30 days from when the customer saw the damage, unless someone was home, then from when the pipe burst.",
      "Count 30 days from the day the customer saw the damage, unless someone was home when it burst, then count from the burst.",
      "Count 30 days from the day the customer saw the damage, unless someone was home when the pipe burst, then count from the burst.",
      "The 30 days count from the day the customer saw the damage, unless someone was home when it happened, then from the day of the burst.",
    ])
      assert.ok(ok(rule), `${rule.length} characters`)
  })
  it("still stops a paragraph", () => {
    assert.equal(ok("x".repeat(181)), false)
  })
})

describe("holds", () => {
  const facts = { yes: true, n: 30, pick: "Read" }
  it("compares each kind of fact", () => {
    assert.equal(
      holds({ factId: "yes", is: "equal-to", value: true }, facts),
      true,
    )
    assert.equal(
      holds({ factId: "yes", is: "not-equal-to", value: true }, facts),
      false,
    )
    assert.equal(
      holds({ factId: "pick", is: "equal-to", value: "Read" }, facts),
      true,
    )
  })
  it("includes the bound itself", () => {
    assert.equal(holds({ factId: "n", is: "at-least", value: 30 }, facts), true)
    assert.equal(holds({ factId: "n", is: "at-most", value: 30 }, facts), true)
    assert.equal(holds({ factId: "n", is: "at-most", value: 29 }, facts), false)
  })
  it("never matches a missing fact, a half-arrived condition or the wrong type", () => {
    assert.equal(
      holds({ factId: "gone", is: "not-equal-to", value: 1 }, facts),
      false,
    )
    assert.equal(holds({}, facts), false)
    assert.equal(holds({ factId: "n" }, facts), false)
    assert.equal(
      holds({ factId: "pick", is: "at-least", value: 1 }, facts),
      false,
    )
  })
})

describe("runRule", () => {
  const run = (
    input: WhatIfSimulatorInput,
    edits: Record<string, boolean | number | string> = {},
  ) =>
    runRule(
      {
        ...Object.fromEntries(input.facts.map((f) => [f.id, f.value])),
        ...edits,
      },
      input.checks,
      input.otherwise,
    ).outcomeId

  it("decides the demo claim for every fact the user can change", () => {
    assert.equal(run(claim), "on-time")
    assert.equal(run(claim, { home: true }), "late")
    assert.equal(run(claim, { alert: "Read" }), "late")
    assert.equal(run(claim, { alert: "None" }), "on-time")
    assert.equal(run(claim, { days: 30 }), "on-time")
    assert.equal(run(claim, { days: 31 }), "late")
    assert.equal(outcomeOfCase(claim).outcomeId, "on-time")
  })
  it("needs every condition of a check, and takes the first check that holds", () => {
    assert.equal(run(refund), "credit")
    assert.equal(run(refund, { opened: false }), "full")
    assert.equal(run(refund, { opened: false, days: 15 }), "credit")
    assert.equal(run(refund, { days: 31 }), "none")
    assert.equal(run(refund, { damaged: true, days: 60 }), "full")
  })
  it("falls back when nothing holds, and never on a check with no conditions", () => {
    const empty: Check[] = [{ when: [], outcomeId: "a", because: "" }]
    assert.deepEqual(runRule({}, empty, { outcomeId: "b", because: "x" }), {
      outcomeId: "b",
      because: "x",
      index: -1,
    })
  })
})

describe("facts", () => {
  it("lists only what differs from the case", () => {
    assert.deepEqual(changedFacts({ a: true, b: 2 }, { a: true, b: 1 }), ["b"])
    assert.deepEqual(changedFacts({ a: 1 }, { a: 1 }), [])
  })
  it("reads in words", () => {
    assert.equal(formatFact(false, undefined, "en-US"), "No")
    assert.equal(formatFact(1200, "days", "en-US"), "1,200 days")
    assert.equal(formatFact(0, undefined, "en-US"), "0")
    assert.equal(formatFact(1, "days", "en-US"), "1 day")
  })
})

describe("what-if schema", () => {
  const paths = (v: unknown) => {
    const r = whatIfSimulatorSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."))
  }
  const [home, alert, days] = claim.facts
  it("accepts every demo scenario", () => {
    for (const s of Object.values(scenarios))
      assert.deepEqual(paths(s.data), [])
  })
  it("rejects values that don't fit their fact", () => {
    assert.deepEqual(
      paths({ ...claim, facts: [{ ...home, value: "no" }, alert, days] }),
      ["facts.0.value"],
    )
    assert.ok(
      paths({
        ...claim,
        facts: [home, { ...alert, value: "Seen" }, days],
      }).includes("facts.1.value"),
    )
    assert.deepEqual(
      paths({ ...claim, facts: [home, alert, { ...days, value: 99 }] }),
      ["facts.2.value"],
    )
    assert.ok(
      paths({
        ...claim,
        facts: [home, alert, { ...days, max: undefined }],
      }).includes("facts.2"),
    )
  })
  it("rejects conditions the card can't run", () => {
    const check = (when: unknown) => ({
      ...claim,
      checks: [{ ...claim.checks[0], when: [when] }, ...claim.checks.slice(1)],
    })
    assert.ok(
      paths(check({ factId: "nope", is: "equal-to", value: true })).includes(
        "checks.0.when.0.factId",
      ),
    )
    assert.ok(
      paths(check({ factId: "home", is: "at-least", value: true })).includes(
        "checks.0.when.0.is",
      ),
    )
    assert.ok(
      paths(check({ factId: "home", is: "equal-to", value: 3 })).includes(
        "checks.0.when.0.value",
      ),
    )
  })
  it("rejects a fact no check uses, and a rule with one possible outcome", () => {
    assert.deepEqual(paths({ ...claim, checks: claim.checks.slice(1) }), [
      "facts.0",
    ])
    assert.deepEqual(
      paths({
        ...claim,
        checks: claim.checks.map((c) => ({ ...c, outcomeId: "late" })),
      }),
      ["checks"],
    )
  })
})

describe("what-if rendering", () => {
  it("renders every streaming frame, and half-arrived facts", () => {
    for (const s of Object.values(scenarios)) {
      for (const f of frames(s.data)) {
        assert.match(
          render(f as WhatIfSimulatorProps),
          /data-slot="what-if-simulator"/,
        )
      }
    }
    render({
      status: "streaming",
      facts: [
        {},
        { id: "a", label: "A", type: "choice", value: "x" },
        { id: "b", label: "B", type: "number", value: 1 },
      ],
    })
  })
  it("doesn't decide while the rule is still arriving", () => {
    assert.doesNotMatch(render({ ...claim, status: "streaming" }), /Outcome:/)
  })
  it("says the outcome of the real case in words", () => {
    assert.match(
      render(claim),
      /Outcome: On time\. She couldn(&#x27;|')t have known sooner/,
    )
  })
  it("asks for a judgement only in mode 'check'", () => {
    assert.match(render(claim), /That(&#x27;|')s right/)
    assert.doesNotMatch(render(refund), /That(&#x27;|')s right/)
  })
  it("restores an answer as a record, without controls", () => {
    const html = render({
      ...claim,
      result: {
        action: "wrong",
        facts: { home: true, alert: "Not read", days: 1 },
        outcomeId: "late",
        changed: ["home"],
      },
    })
    assert.match(html, /data-status="decided"/)
    assert.match(html, /Someone was home: Yes/)
    assert.match(html, />Late</)
    assert.doesNotMatch(html, /<button|<input/)
  })
})
