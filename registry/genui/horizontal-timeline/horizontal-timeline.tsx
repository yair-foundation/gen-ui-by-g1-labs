"use client"

import * as React from "react"
import { CheckIcon, CircleHelpIcon } from "lucide-react"
import { MotionConfig, motion } from "motion/react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  RadioMark,
  RollingDigits,
  genuiStepIn,
} from "@/components/genui/genui-motion"
import { WhyDisabled } from "@/components/genui/hint"
import { useGenUILocale } from "@/components/genui/locale"
import {
  Skeleton,
  Surface,
  SurfaceDescription,
  SurfaceFooter,
  SurfaceHeader,
  SurfaceTitle,
  genuiMotion,
  genuiType,
  surfaceInset,
} from "@/components/genui/surface"

import {
  clearOf,
  dayNumber,
  deadlineDay,
  formatCount,
  formatDay,
  formatGap,
  formatSpan,
  isoDay,
  outcomeOf,
  positionOf,
  segmentWidths,
  spansYears,
} from "./horizontal-timeline-utils"
import type {
  HorizontalTimelineChoice,
  HorizontalTimelineDraft,
  HorizontalTimelineEvent,
  HorizontalTimelineInput,
  HorizontalTimelineResult,
  HorizontalTimelineRule,
} from "./horizontal-timeline.schema"

export type HorizontalTimelineStatus =
  | "streaming"
  | "ready"
  | "submitting"
  | "decided"

export type HorizontalTimelineProps = Partial<
  Omit<HorizontalTimelineInput, "events" | "rule">
> & {
  /** Events and the rule may be partial while the tool call streams. */
  events?: Partial<HorizontalTimelineEvent>[]
  rule?: Partial<HorizontalTimelineRule>
  /**
   * Lifecycle, controlled by the host. When omitted, the component tracks the
   * user's decision itself.
   */
  status?: HorizontalTimelineStatus
  /** Mode 'decide': called once with the user's answer. */
  onResult?: (result: HorizontalTimelineResult) => void
  /** Called on every pick, before (or without) a decision. */
  onDraft?: (draft: HorizontalTimelineDraft) => void
  /** An answer from history. Renders it and never calls onResult. */
  result?: HorizontalTimelineResult
  className?: string
}

type ReadyEvent = HorizontalTimelineEvent & { day: number }

// The narrowest an event's column can get before we go vertical.
const COL_MIN = 96
const COL_MIN_YEAR = 120 // keeps "Dec 30, 2025" on one line
const COL_MAX = 148
const NODE = 24 // height of the row the axis runs through
const FLAG_H = 28 // the lane above the axis, for the deadline
const FLAG_W = 168 // fits "Deadline" and a date with its year

const NO_EVENTS: Partial<HorizontalTimelineEvent>[] = []

/** The width of an element, kept current as it resizes. */
function useWidth<T extends HTMLElement>(fallback: number) {
  const ref = React.useRef<T>(null)
  const [width, setWidth] = React.useState(fallback)
  React.useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const measure = () =>
      setWidth(Math.round(el.getBoundingClientRect().width) || fallback)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [fallback])
  return [ref, width] as const
}

export function HorizontalTimeline({
  title,
  mode = "show",
  question,
  rule,
  startOptions,
  events = NO_EVENTS,
  status: statusProp,
  onResult,
  onDraft,
  result,
  className,
}: HorizontalTimelineProps) {
  const locale = useGenUILocale()
  const baseId = React.useId()
  const titleId = `${baseId}-title`
  const [picked, setPicked] = React.useState<string | null>(null)
  const [answer, setAnswer] = React.useState<HorizontalTimelineResult | null>(
    result ?? null,
  )

  // A host-provided "ready" (or nothing) yields to the user's decision.
  const status: HorizontalTimelineStatus =
    answer && (statusProp === undefined || statusProp === "ready")
      ? "decided"
      : (statusProp ?? "ready")
  const streaming = status === "streaming"
  const interactive = mode !== "show"

  const ready = events
    .flatMap((e): ReadyEvent[] => {
      const day = dayNumber(e.date)
      return e.id && e.label && e.date && day !== null
        ? [{ id: e.id, label: e.label, date: e.date, detail: e.detail, day }]
        : []
    })
    .sort((a, b) => a.day - b.day)
  const first = ready[0]
  const last = ready[ready.length - 1]
  const withYear = spansYears(ready.map((e) => e.day))

  const count = rule?.count
  const unit = rule?.unit ?? "days"
  const end = ready.find((e) => e.id === rule?.endId)
  const canStart = (e: ReadyEvent) =>
    Boolean(end) &&
    e.id !== end?.id &&
    e.day <= (end?.day ?? 0) &&
    (!startOptions || startOptions.includes(e.id))

  // Before a pick, the axis shows the start the rule uses today, if any.
  const start = ready.find((e) => e.id === (picked ?? rule?.startId))
  const choiceFrom = (from: ReadyEvent): HorizontalTimelineChoice | null => {
    if (!end || !count) return null
    const o = outcomeOf(from.day, end.day, count, unit)
    return {
      action: "choose-start",
      eventId: from.id,
      startDate: from.date,
      deadline: isoDay(o.deadline),
      outcome: o.status,
      days: o.days,
    }
  }
  const outcome =
    start && end && count
      ? outcomeOf(start.day, end.day, count, unit)
      : undefined

  // Room for the latest deadline any start can give, so events hold still
  // while the deadline moves.
  const starts = interactive ? ready.filter(canStart) : start ? [start] : []
  const tailDay = count
    ? Math.max(
        ...[...starts, ...(start ? [start] : [])].map((e) =>
          deadlineDay(e.day, count, unit),
        ),
        last?.day ?? 0,
      )
    : (last?.day ?? 0)

  const pick = (e: ReadyEvent) => {
    setPicked(e.id)
    const draft = choiceFrom(e)
    if (draft) onDraft?.(draft)
  }
  const respond = (r: HorizontalTimelineResult) => {
    setAnswer(r)
    onResult?.(r)
  }

  const period = count ? formatCount(count, unit, locale) : ""
  const sentence =
    outcome && start && end
      ? `${period} from ${start.label} ends on ${formatDay(outcome.deadline, locale, true)}. ${end.label}, ${formatDay(end.day, locale, true)}: ${formatCount(outcome.days, "days", locale)} ${outcome.status === "late" ? "past the deadline" : "to spare"}.`
      : ""

  // Decided: a compact record for the chat history.
  if (status === "decided" && answer) {
    const chosen =
      answer.action === "choose-start"
        ? ready.find((e) => e.id === answer.eventId)
        : undefined
    const chosenDay =
      answer.action === "choose-start" ? dayNumber(answer.startDate) : null
    const deadline =
      answer.action === "choose-start" ? dayNumber(answer.deadline) : null
    return (
      <MotionConfig reducedMotion="user">
        <Surface
          data-slot="horizontal-timeline"
          data-status={status}
          aria-labelledby={titleId}
          className={className}
        >
          <SurfaceHeader className="flex-row items-center gap-3">
            <SurfaceTitle id={titleId} className="min-w-0 flex-1">
              {title}
            </SurfaceTitle>
            <p
              role="status"
              className={cn(genuiType.meta, "flex shrink-0 items-center gap-1")}
            >
              {answer.action === "unsure" ? (
                <>
                  <CircleHelpIcon aria-hidden className="size-3.5" />
                  Not sure
                </>
              ) : (
                <>
                  <CheckIcon aria-hidden className="size-3.5" />
                  Confirmed
                </>
              )}
            </p>
          </SurfaceHeader>
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-border py-3",
              surfaceInset,
            )}
          >
            <div className="min-w-0">
              {question && <p className={genuiType.meta}>{question}</p>}
              {answer.action === "choose-start" ? (
                <p className={genuiType.title}>
                  {chosen?.label ?? "From"}
                  {chosenDay !== null &&
                    `${chosen ? ", " : " "}${formatDay(chosenDay, locale, withYear)}`}
                  {deadline !== null && (
                    <span className="font-normal text-muted-foreground">
                      {" · "}
                      {period ? `${period}, to ` : "to "}
                      {formatDay(deadline, locale, withYear)}
                    </span>
                  )}
                </p>
              ) : (
                <p className={genuiType.title}>No start chosen</p>
              )}
            </div>
            {answer.action === "choose-start" && (
              <OutcomeBadge status={answer.outcome} />
            )}
          </div>
        </Surface>
      </MotionConfig>
    )
  }

  const locked = streaming || status === "submitting"
  const view: ViewProps = {
    ready,
    tailDay,
    windowed: outcome && start && end ? { start, end, ...outcome } : undefined,
    hasRule: Boolean(rule),
    locale,
    withYear,
    renderEvent: (e, axis) => {
      const text = (
        <EventText
          event={e}
          date={formatDay(e.day, locale, withYear)}
          centred={axis === "x"}
          tag={
            interactive && mode === "decide" && e.id === rule?.startId
              ? "Current"
              : undefined
          }
        />
      )
      if (!interactive || !canStart(e)) {
        return (
          <div className={cn("flex", axis === "x" ? "flex-col" : "gap-3")}>
            <Node />
            <div
              className={cn(
                "min-w-0 flex-1",
                axis === "x" ? "px-1 pt-3" : "pt-0.5",
                interactive && axis === "y" && "px-3",
                // Lines up with the text inside the option boxes.
                interactive && axis === "x" && "pt-[21px]",
              )}
            >
              {text}
            </div>
          </div>
        )
      }
      const checked = picked
        ? picked === e.id
        : mode === "explore" && e.id === rule?.startId
      return (
        <label
          className={cn(
            "group/start flex cursor-pointer select-none has-disabled:cursor-default",
            axis === "x" ? "flex-col" : "gap-3",
          )}
        >
          <input
            type="radio"
            name={`${baseId}-start`}
            value={e.id}
            checked={checked}
            disabled={locked}
            onChange={() => pick(e)}
            className="peer sr-only"
          />
          <span
            className={cn(
              "z-10 flex shrink-0 justify-center",
              axis === "y" && "pt-2",
            )}
          >
            <RadioMark checked={checked} className="bg-card" />
          </span>
          <span
            className={cn(
              "block min-h-11 min-w-0 flex-1 rounded-[10px] border border-border py-2 transition-colors",
              axis === "x" ? "mx-1 mt-3 px-1.5" : "px-3",
              checked
                ? "border-choice ring-2 ring-choice ring-inset"
                : "group-hover/start:bg-muted/60 group-has-disabled/start:bg-transparent dark:group-hover/start:bg-white/5",
              // An outline, so the focus ring sits outside the selected edge.
              "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
            )}
          >
            {text}
          </span>
        </label>
      )
    },
  }

  return (
    <MotionConfig reducedMotion="user">
      <Surface
        data-slot="horizontal-timeline"
        data-status={status}
        aria-busy={streaming || status === "submitting"}
        aria-labelledby={titleId}
        className={className}
      >
        <SurfaceHeader>
          <SurfaceTitle id={titleId}>{title}</SurfaceTitle>
          <SurfaceDescription>
            {first && last ? formatSpan(first.day, last.day, locale) : " "}
          </SurfaceDescription>
        </SurfaceHeader>

        <fieldset
          className={cn("min-w-0 border-t border-border py-3", surfaceInset)}
        >
          {interactive && question ? (
            <legend className="float-left mb-3 w-full text-[16px] leading-6 font-medium">
              {question}
            </legend>
          ) : (
            <legend className="sr-only">
              {interactive ? "Count the period from" : "Events"}
            </legend>
          )}
          <div className={cn("clear-both", streaming && "min-h-20")}>
            {ready.length === 0 ? (
              <Skeleton className="h-24 w-full" />
            ) : (
              <Axis
                {...view}
                // More events are coming: count on three, and on a deadline
                // past them when any start can be picked.
                expected={streaming ? (interactive && rule ? 3.5 : 3) : 0}
              />
            )}
          </div>
        </fieldset>

        {rule && (
          <div
            className={cn(
              "flex min-h-[84px] flex-col justify-center border-t border-border py-3",
              surfaceInset,
            )}
          >
            {outcome && start ? (
              <div aria-hidden>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <p className="flex flex-wrap items-baseline gap-x-2">
                    <span className={genuiType.stat}>
                      <RollingDigits
                        text={formatCount(outcome.days, "days", locale)}
                      />
                    </span>
                    <span className={genuiType.meta}>
                      {outcome.status === "late"
                        ? "past the deadline"
                        : "to spare"}
                    </span>
                  </p>
                  <span className="ml-auto">
                    <OutcomeBadge status={outcome.status} />
                  </span>
                </div>
                <p className={genuiType.meta}>
                  {period} from {start.label}
                </p>
              </div>
            ) : streaming ? (
              <Skeleton className="h-10 w-48" />
            ) : (
              <p aria-hidden className={genuiType.meta}>
                Pick a start to see the deadline
              </p>
            )}
            <p className="sr-only" aria-live="polite">
              {streaming ? "" : sentence}
            </p>
          </div>
        )}

        {mode === "decide" && (
          <SurfaceFooter className="justify-end">
            <Button
              size="sm"
              variant="secondary"
              disabled={locked}
              onClick={() => respond({ action: "unsure" })}
            >
              Not sure
            </Button>
            <WhyDisabled
              when={!picked || locked}
              reason={
                streaming
                  ? "Still loading"
                  : status === "submitting"
                    ? "Sending"
                    : "Pick a start first"
              }
            >
              <Button
                size="sm"
                disabled={!picked || locked}
                onClick={() => {
                  const choice = start && choiceFrom(start)
                  if (choice) respond(choice)
                }}
              >
                Confirm start
              </Button>
            </WhyDisabled>
          </SurfaceFooter>
        )}
      </Surface>
    </MotionConfig>
  )
}

// The Renderer hands this component onDraft.
HorizontalTimeline.genuiDraft = true

type ViewProps = {
  ready: ReadyEvent[]
  /** The last day the axis has to reach: an event or a deadline. */
  tailDay: number
  windowed?: {
    start: ReadyEvent
    end: ReadyEvent
    deadline: number
    status: "on-time" | "late"
  }
  hasRule: boolean
  locale: string
  withYear: boolean
  renderEvent: (event: ReadyEvent, axis: "x" | "y") => React.ReactNode
}

/** Horizontal when every event gets a readable column, else a vertical rail. */
function Axis({ expected, ...props }: ViewProps & { expected: number }) {
  const [ref, width] = useWidth<HTMLDivElement>(640)
  const { ready, tailDay } = props
  // Half a column at each end, a full one between events, one for the tail.
  const columns =
    ready.length + (tailDay > ready[ready.length - 1].day ? 0.5 : 0)
  // Room for what is still to come, so a phone doesn't turn mid-stream.
  const needed = Math.max(columns, expected)
  return (
    // Sized by the card, never by its own fixed columns, so it can shrink.
    <div ref={ref} className="contain-inline-size">
      {width >= needed * (props.withYear ? COL_MIN_YEAR : COL_MIN) ? (
        <Horizontal
          {...props}
          width={width}
          col={Math.min(COL_MAX, width / columns)}
        />
      ) : (
        <Vertical {...props} />
      )}
    </div>
  )
}

function Horizontal({
  ready,
  tailDay,
  windowed,
  hasRule,
  locale,
  withYear,
  renderEvent,
  width,
  col,
}: ViewProps & { width: number; col: number }) {
  const lastDay = ready[ready.length - 1].day
  const tail = tailDay > lastDay
  const days = ready.map((e) => e.day)
  const gaps = days.slice(1).map((d, i) => d - days[i])
  if (tail) gaps.push(tailDay - lastDay)
  const room = width - col / 2 - (tail ? 1 : col / 2)
  const points: { day: number; x: number }[] = [{ day: days[0], x: col / 2 }]
  segmentWidths(gaps, room, col).forEach((w, i) => {
    points.push({
      day: days[i + 1] ?? tailDay,
      x: points[points.length - 1].x + w,
    })
  })
  const x0 = points[0].x
  const xEnd = points[points.length - 1].x
  const top = (hasRule ? FLAG_H : 0) + NODE / 2
  const xOf = (e: ReadyEvent) => points[ready.indexOf(e)].x
  const deadlineX = windowed
    ? clearOf(positionOf(windowed.deadline, points), windowed.deadline, points)
    : 0
  const bar = (from: number, to: number) => ({
    x: from,
    scaleX: Math.max(0, to - from),
  })

  return (
    <div className="relative">
      <div aria-hidden className="absolute inset-x-0 top-0">
        <div
          className="absolute h-0.5 -translate-y-1/2 bg-border"
          style={{ left: x0, width: xEnd - x0, top }}
        />
        {windowed && (
          <>
            <motion.div
              className="absolute left-0 w-px origin-left bg-choice"
              style={{ top: top - 2, height: 4 }}
              initial={bar(xOf(windowed.start), xOf(windowed.start))}
              animate={bar(xOf(windowed.start), deadlineX)}
              transition={genuiMotion.glide}
            />
            <motion.div
              className="absolute left-0 w-px origin-left bg-red-500 dark:bg-red-400"
              style={{ top: top - 2, height: 4 }}
              initial={bar(deadlineX, deadlineX)}
              animate={bar(
                deadlineX,
                windowed.status === "late" ? xOf(windowed.end) : deadlineX,
              )}
              transition={genuiMotion.glide}
            />
            <motion.div
              className="absolute top-0 left-0"
              initial={{ x: deadlineX, opacity: 0 }}
              animate={{ x: deadlineX, opacity: 1 }}
              transition={genuiMotion.glide}
            >
              <span
                className="absolute -left-px w-0.5 bg-foreground"
                style={{ top: 22, height: top - 22 + 7 }}
              />
              <span
                className={cn(
                  genuiType.body,
                  "absolute top-0 text-center font-medium whitespace-nowrap",
                )}
                // Centred on the tick, but never past the card's edges.
                style={{
                  width: FLAG_W,
                  left:
                    Math.min(
                      width - FLAG_W,
                      Math.max(0, deadlineX - FLAG_W / 2),
                    ) - deadlineX,
                }}
              >
                Deadline {formatDay(windowed.deadline, locale, withYear)}
              </span>
            </motion.div>
          </>
        )}
        {ready.slice(1).map((e, i) => (
          <span
            key={e.id}
            className={cn(
              genuiType.meta,
              "absolute -translate-x-1/2 whitespace-nowrap",
            )}
            style={{ left: (points[i].x + points[i + 1].x) / 2, top: top + 5 }}
          >
            {formatGap(e.day - ready[i].day, locale)}
          </span>
        ))}
      </div>
      <ol
        className="flex items-start"
        style={{ paddingTop: hasRule ? FLAG_H : 0 }}
      >
        {ready.map((e, i) => (
          <motion.li
            key={e.id}
            {...genuiStepIn}
            className="relative shrink-0"
            style={{
              width: col,
              marginLeft: i === 0 ? 0 : points[i].x - points[i - 1].x - col,
            }}
          >
            {renderEvent(e, "x")}
            <GapNote ready={ready} index={i} locale={locale} />
          </motion.li>
        ))}
      </ol>
    </div>
  )
}

function Vertical({
  ready,
  windowed,
  locale,
  withYear,
  renderEvent,
}: ViewProps) {
  type Row = { day: number; event?: ReadyEvent }
  const rows: Row[] = ready.map((event) => ({ day: event.day, event }))
  if (windowed) {
    const after = rows.findIndex((r) => r.day > windowed.deadline)
    rows.splice(after < 0 ? rows.length : after, 0, { day: windowed.deadline })
  }
  const tone = (day: number, next: number) => {
    if (!windowed) return "bg-border"
    if (day >= windowed.start.day && next <= windowed.deadline) {
      return "bg-choice"
    }
    return day >= windowed.deadline && next <= windowed.end.day
      ? "bg-red-500 dark:bg-red-400"
      : "bg-border"
  }
  return (
    <ol className="flex flex-col">
      {rows.map((row, i) => {
        const next = rows[i + 1]
        const index = row.event ? ready.indexOf(row.event) : -1
        return (
          <motion.li
            key={row.event?.id ?? "deadline"}
            layout="position"
            transition={genuiMotion.glide}
            className="relative"
          >
            {next && (
              <span
                aria-hidden
                className={cn(
                  "absolute top-3 -bottom-3 left-[11px] w-0.5",
                  tone(row.day, next.day),
                )}
              />
            )}
            {row.event ? (
              renderEvent(row.event, "y")
            ) : (
              <div aria-hidden className="flex gap-3">
                <span className="relative flex h-6 w-6 shrink-0 items-center justify-center">
                  <span className="h-0.5 w-4 bg-foreground" />
                </span>
                <p className={cn(genuiType.body, "pt-0.5 font-medium")}>
                  Deadline {formatDay(row.day, locale, withYear)}
                </p>
              </div>
            )}
            {next && (
              <p aria-hidden className={cn(genuiType.meta, "py-1.5 pl-9")}>
                {formatGap(next.day - row.day, locale)}
              </p>
            )}
            {index >= 0 && (
              <GapNote ready={ready} index={index} locale={locale} />
            )}
          </motion.li>
        )
      })}
    </ol>
  )
}

/** The time since the previous event, in words. The drawn one is decorative. */
function GapNote({
  ready,
  index,
  locale,
}: {
  ready: ReadyEvent[]
  index: number
  locale: string
}) {
  const previous = ready[index - 1]
  if (!previous) return null
  return (
    <span className="sr-only">
      {ready[index].day === previous.day
        ? `Same day as ${previous.label}`
        : `${formatGap(ready[index].day - previous.day, locale)} after ${previous.label}`}
    </span>
  )
}

/** A plain event: a dot on the axis. */
function Node() {
  return (
    <span
      aria-hidden
      className="relative z-10 flex h-6 min-w-6 shrink-0 items-center justify-center"
    >
      <span className="size-3 rounded-full bg-foreground" />
    </span>
  )
}

function EventText({
  event,
  date,
  centred,
  tag,
}: {
  event: ReadyEvent
  date: string
  centred: boolean
  tag?: string
}) {
  return (
    <span
      className={cn(
        "flex flex-col",
        centred ? "items-center text-center" : "items-start",
      )}
    >
      <span className={cn(genuiType.meta, "tabular-nums")}>{date}</span>
      <span className={cn(genuiType.title, "max-w-full break-words")}>
        {event.label}
      </span>
      {event.detail && <span className={genuiType.meta}>{event.detail}</span>}
      {tag && (
        <Badge variant="info" className="mt-1">
          {tag}
        </Badge>
      )}
    </span>
  )
}

function OutcomeBadge({ status }: { status: "on-time" | "late" }) {
  return status === "late" ? (
    <Badge variant="destructive">Late</Badge>
  ) : (
    <Badge variant="success">On time</Badge>
  )
}
