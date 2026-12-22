import assert from "node:assert/strict"
import { describe, it } from "node:test"
import { renderToStaticMarkup } from "react-dom/server"

import {
  SourceComparison,
  type SourceComparisonProps,
} from "../source-comparison"
import {
  formatEdition,
  hasPhrase,
  splitQuote,
} from "../source-comparison-utils"
import {
  type SourceComparisonInput,
  sourceComparisonSchema,
} from "../source-comparison.schema"
import { frames, scenarios } from "./fixtures"

const claim = scenarios.claim.data as SourceComparisonInput
const render = (props: SourceComparisonProps) =>
  renderToStaticMarkup(<SourceComparison {...props} />)

describe("splitQuote", () => {
  const joined = (q: string, p: string[]) =>
    splitQuote(q, p)
      .map((x) => (x.marked ? `[${x.text}]` : x.text))
      .join("")

  it("marks the phrases and keeps every character of the quote", () => {
    assert.equal(
      joined("within 30 days of loss", ["30 days", "loss"]),
      "within [30 days] of [loss]",
    )
    assert.equal(joined("loss", ["loss"]), "[loss]")
  })

  it("merges phrases that overlap or touch", () => {
    assert.equal(
      joined("the date of loss", ["date of", "of loss"]),
      "the [date of loss]",
    )
  })

  it("skips a phrase that is missing, empty or still arriving", () => {
    assert.equal(joined("the date", ["loss", "", " "]), "the date")
    assert.deepEqual(splitQuote("", ["a"]), [])
  })

  it("treats curly and straight quotes as the same", () => {
    assert.equal(
      joined("the insurer’s copy", ["insurer's"]),
      "the [insurer’s] copy",
    )
    assert.equal(hasPhrase("the insurer's", "insurer’s"), true)
  })
})

describe("formatEdition", () => {
  it("shows month and year without shifting the day", () => {
    assert.equal(formatEdition("2024-03", "en-US"), "Mar 2024")
    assert.equal(formatEdition("2024-03-01", "en-US"), "Mar 2024")
  })
  it("drops anything that isn't a date", () => {
    for (const d of [undefined, "", "2024", "2024-13"])
      assert.equal(formatEdition(d, "en-US"), undefined)
  })
})

describe("source comparison schema", () => {
  const paths = (v: unknown) => {
    const r = sourceComparisonSchema.safeParse(v)
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."))
  }
  it("accepts every demo scenario", () => {
    for (const s of Object.values(scenarios))
      assert.deepEqual(paths(s.data), [])
  })
  it("rejects a phrase that isn't in its quote", () => {
    const [a, b] = claim.sources
    assert.deepEqual(
      paths({ ...claim, sources: [a, { ...b, phrases: ["date of loss"] }] }),
      ["sources.1.phrases.0"],
    )
  })
  it("rejects one source, repeated ids and unsafe links", () => {
    const [a, b] = claim.sources
    assert.deepEqual(paths({ ...claim, sources: [a] }), ["sources"])
    assert.deepEqual(paths({ ...claim, sources: [a, { ...b, id: a.id }] }), [
      "sources",
    ])
    assert.ok(
      paths({
        ...claim,
        sources: [a, { ...b, url: "javascript:alert(1)" }],
      }).includes("sources.1.url"),
    )
  })
})

describe("source comparison rendering", () => {
  it("renders every streaming frame, and half-arrived sources", () => {
    for (const s of Object.values(scenarios)) {
      for (const f of frames(s.data)) {
        assert.match(
          render(f as SourceComparisonProps),
          /data-slot="source-comparison"/,
        )
      }
    }
    render({
      status: "streaming",
      sources: [{}, { id: "a", name: "A", quote: "Half a sen" }],
    })
  })
  it("marks the clashing words and links a source that has an address", () => {
    assert.match(render(claim), /<mark[^>]*>the date of loss<\/mark>/)
    assert.match(
      render(scenarios.leave.data as SourceComparisonProps),
      /opens in a new tab/,
    )
  })
})
