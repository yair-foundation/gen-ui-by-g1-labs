import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { horizontalTimelineSchema } from "../horizontal-timeline.schema"
import {
  clearOf,
  dayNumber,
  deadlineDay,
  formatCount,
  formatDay,
  formatGap,
  isoDay,
  outcomeOf,
  positionOf,
  segmentWidths,
  spansYears,
} from "../horizontal-timeline-utils"
import { scenarios } from "./fixtures"

const day = (iso: string) => {
  const n = dayNumber(iso)
  assert.notEqual(n, null, iso)
  return n as number
}
const end = (iso: string, count: number, unit: "days" | "weeks" | "months") =>
  isoDay(deadlineDay(day(iso), count, unit))

describe("dayNumber", () => {
  it("round-trips real dates", () => {
    assert.equal(isoDay(day("2026-01-02")), "2026-01-02")
    assert.equal(isoDay(day("2028-02-29")), "2028-02-29")
  })

  it("rejects dates that don't exist, times and half-streamed text", () => {
    for (const bad of [
      "2026-02-31",
      "2026-13-01",
      "2026-01-02T10:00",
      "2026-0",
      "",
      undefined,
    ]) {
      assert.equal(dayNumber(bad), null, String(bad))
    }
  })
})

describe("deadlineDay", () => {
  it("doesn't count the start day", () => {
    assert.equal(end("2026-01-02", 30, "days"), "2026-02-01")
    assert.equal(end("2026-02-20", 30, "days"), "2026-03-22")
    assert.equal(end("2026-01-02", 2, "weeks"), "2026-01-16")
  })

  it("ends a month on its last day when it is too short", () => {
    assert.equal(end("2026-01-31", 1, "months"), "2026-02-28")
    assert.equal(end("2028-01-31", 1, "months"), "2028-02-29")
    assert.equal(end("2024-02-29", 12, "months"), "2025-02-28")
    assert.equal(end("2024-11-19", 24, "months"), "2026-11-19")
    assert.equal(end("2026-12-15", 1, "months"), "2027-01-15")
  })

  it("isn't moved by a clock change", () => {
    assert.equal(end("2026-03-01", 30, "days"), "2026-03-31")
  })
})

describe("outcomeOf", () => {
  const report = day("2026-02-21")

  it("flips with the start", () => {
    assert.deepEqual(outcomeOf(day("2026-01-02"), report, 30, "days"), {
      deadline: day("2026-02-01"),
      status: "late",
      days: 20,
    })
    assert.deepEqual(outcomeOf(day("2026-02-20"), report, 30, "days"), {
      deadline: day("2026-03-22"),
      status: "on-time",
      days: 29,
    })
  })

  it("is on time on the last day and late the day after", () => {
    assert.equal(outcomeOf(report - 30, report, 30, "days").status, "on-time")
    assert.equal(outcomeOf(report - 30, report, 30, "days").days, 0)
    assert.equal(outcomeOf(report - 31, report, 30, "days").status, "late")
    assert.equal(outcomeOf(report - 31, report, 30, "days").days, 1)
  })
})

describe("segmentWidths", () => {
  const sum = (ns: number[]) => Math.round(ns.reduce((a, b) => a + b, 0))

  it("is proportional when every gap has room", () => {
    assert.deepEqual(segmentWidths([10, 30], 400, 50), [100, 300])
  })

  it("keeps short gaps readable and still fills the width", () => {
    const widths = segmentWidths([49, 1], 500, 100)
    assert.deepEqual(widths, [400, 100])
    const chained = segmentWidths([700, 20, 1, 1], 600, 100)
    assert.equal(sum(chained), 600)
    assert.ok(chained.every((w) => w >= 100))
  })

  it("handles events on the same day, and too little room", () => {
    assert.deepEqual(segmentWidths([0, 0], 400, 100), [200, 200])
    assert.deepEqual(segmentWidths([0, 10], 400, 100), [100, 300])
    assert.deepEqual(segmentWidths([5, 1], 100, 90), [50, 50])
    assert.deepEqual(segmentWidths([], 100, 90), [])
  })
})

describe("positionOf", () => {
  const points = [
    { day: 0, x: 50 },
    { day: 40, x: 450 },
    { day: 41, x: 550 },
  ]

  it("interpolates inside the segment the day falls in", () => {
    assert.equal(positionOf(30, points), 350)
    assert.equal(positionOf(40, points), 450)
  })

  it("clamps to the ends", () => {
    assert.equal(positionOf(-5, points), 50)
    assert.equal(positionOf(90, points), 550)
    assert.equal(positionOf(3, []), 0)
  })
})

describe("clearOf", () => {
  const points = [
    { day: 0, x: 50 },
    { day: 100, x: 450 },
  ]

  it("moves a deadline off a mark, on its own side", () => {
    assert.equal(clearOf(446, 99, points), 428)
    assert.equal(clearOf(54, 1, points), 72)
    assert.equal(clearOf(250, 50, points), 250)
  })

  it("leaves a deadline on the event's own day where it is", () => {
    assert.equal(clearOf(450, 100, points), 450)
  })
})

describe("formatting", () => {
  it("follows the locale and the number", () => {
    assert.equal(formatGap(0), "Same day")
    assert.equal(formatGap(1), "1 day")
    assert.equal(formatCount(1), "1 day")
    assert.equal(formatCount(49), "49 days")
    assert.equal(formatCount(24, "months"), "24 months")
    assert.equal(formatCount(1, "days", "de-DE"), "1 Tag")
    assert.equal(formatDay(day("2026-01-02")), "Jan 2")
    assert.equal(formatDay(day("2026-01-02"), "en-GB", true), "2 Jan 2026")
  })

  it("asks for a year only when the dates cross one", () => {
    assert.equal(spansYears([day("2026-01-02"), day("2026-12-31")]), false)
    assert.equal(spansYears([day("2025-12-31"), day("2026-01-01")]), true)
  })
})

describe("schema", () => {
  const events = [
    { id: "a", date: "2026-01-02", label: "Pipe burst" },
    { id: "b", date: "2026-02-20", label: "Discovered" },
    { id: "c", date: "2026-02-21", label: "Reported" },
  ]
  const decide = {
    title: "Claim",
    mode: "decide",
    question: "Where should the 30 days begin?",
    rule: { count: 30, endId: "c" },
    events,
  }
  const fails = (input: unknown, path: string) => {
    const r = horizontalTimelineSchema.safeParse(input)
    assert.equal(r.success, false, `expected an issue at ${path}`)
    const paths = r.error?.issues.map((i) => i.path.join(".")) ?? []
    assert.ok(paths.includes(path), `${path} not in ${paths.join(", ")}`)
  }

  it("accepts every demo scenario", () => {
    for (const [key, s] of Object.entries(scenarios)) {
      const r = horizontalTimelineSchema.safeParse(s.data)
      assert.equal(r.success, true, `${key}: ${r.error?.message}`)
    }
  })

  it("asks for what each mode needs", () => {
    assert.equal(horizontalTimelineSchema.safeParse(decide).success, true)
    fails({ ...decide, question: undefined }, "question")
    fails({ ...decide, rule: undefined }, "rule")
    fails({ ...decide, mode: "explore" }, "rule.startId")
  })

  it("rejects ids that can't work", () => {
    fails({ ...decide, rule: { count: 30, endId: "x" } }, "rule.endId")
    fails(
      { ...decide, rule: { count: 30, endId: "c", startId: "c" } },
      "rule.startId",
    )
    fails({ ...decide, startOptions: ["a", "c"] }, "startOptions.1")
    fails({ ...decide, rule: { count: 30, endId: "b" } }, "events")
    fails({ ...decide, events: [events[0], events[0], events[2]] }, "events")
  })

  it("rejects dates that don't exist", () => {
    fails(
      {
        title: "Claim",
        events: [{ ...events[0], date: "2026-02-31" }, events[1]],
      },
      "events.0.date",
    )
  })
})
