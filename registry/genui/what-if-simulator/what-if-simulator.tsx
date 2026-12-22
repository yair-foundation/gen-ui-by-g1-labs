"use client"

import * as React from "react"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"
import { CheckIcon, RotateCcwIcon, XIcon } from "lucide-react"
import { MotionConfig, motion } from "motion/react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { genuiStepIn } from "@/components/genui/genui-motion"
import { IconTip } from "@/components/genui/hint"
import { useGenUILocale } from "@/components/genui/locale"
import { Segmented } from "@/components/genui/segmented"
import {
  Skeleton,
  Surface,
  SurfaceDescription,
  SurfaceFooter,
  SurfaceHeader,
  SurfaceTitle,
  genuiType,
  surfaceInset,
} from "@/components/genui/surface"

import {
  type FactValue,
  type FactValues,
  changedFacts,
  formatFact,
  runRule,
} from "./what-if-simulator-utils"
import type {
  WhatIfFact,
  WhatIfOutcome,
  WhatIfSimulatorDraft,
  WhatIfSimulatorInput,
  WhatIfSimulatorResult,
} from "./what-if-simulator.schema"

export type WhatIfSimulatorStatus =
  | "streaming"
  | "ready"
  | "submitting"
  | "decided"

export type WhatIfSimulatorProps = Partial<
  Omit<WhatIfSimulatorInput, "facts">
> & {
  /** Facts may be partial while the tool call streams. */
  facts?: Partial<WhatIfFact>[]
  /**
   * Lifecycle, controlled by the host. When omitted, the component tracks the
   * user's answer itself.
   */
  status?: WhatIfSimulatorStatus
  /** Mode 'check': called once with the user's answer. */
  onResult?: (result: WhatIfSimulatorResult) => void
  /** Called on every change of a fact, before (or without) an answer. */
  onDraft?: (draft: WhatIfSimulatorDraft) => void
  /** An answer from history. Renders it and never calls onResult. */
  result?: WhatIfSimulatorResult
  className?: string
}

type ReadyFact = Partial<WhatIfFact> &
  Pick<WhatIfFact, "id" | "label" | "type" | "value">

const NO_FACTS: Partial<WhatIfFact>[] = []

const isReady = (f: Partial<WhatIfFact>): f is ReadyFact =>
  Boolean(f.id && f.label && f.type) &&
  f.value !== undefined &&
  (f.type !== "choice" || Boolean(f.options)) &&
  (f.type !== "number" || (f.min !== undefined && f.max !== undefined))

export function WhatIfSimulator({
  title,
  rule,
  mode = "explore",
  facts = NO_FACTS,
  outcomes,
  checks,
  otherwise,
  status: statusProp,
  onResult,
  onDraft,
  result,
  className,
}: WhatIfSimulatorProps) {
  const locale = useGenUILocale()
  const titleId = React.useId()
  const [edits, setEdits] = React.useState<FactValues>({})
  const [answer, setAnswer] = React.useState<WhatIfSimulatorResult | null>(
    result ?? null,
  )

  // A host-provided "ready" (or nothing) yields to the user's answer.
  const status: WhatIfSimulatorStatus =
    answer && (statusProp === undefined || statusProp === "ready")
      ? "decided"
      : (statusProp ?? "ready")
  const streaming = status === "streaming"
  const locked = streaming || status === "submitting"

  const ready = facts.filter(isReady)
  const original: FactValues = Object.fromEntries(
    ready.map((f) => [f.id, f.value]),
  )
  const now: FactValues = { ...original, ...edits }
  const outcomeOf = (id?: string) => outcomes?.find((o) => o.id === id)

  // A rule that is still arriving would decide wrongly, so wait for all of it.
  const run =
    !streaming && checks && otherwise
      ? (values: FactValues) => runRule(values, checks, otherwise)
      : null
  const test = (values: FactValues): WhatIfSimulatorDraft | null =>
    run && {
      facts: values,
      outcomeId: run(values).outcomeId,
      changed: changedFacts(values, original),
    }

  const change = (id: string, value: FactValue) => {
    const next = { ...now, [id]: value }
    setEdits(next)
    const draft = test(next)
    if (draft) onDraft?.(draft)
  }
  const reset = () => {
    setEdits({})
    const draft = test(original)
    if (draft) onDraft?.(draft)
  }
  const respond = (action: WhatIfSimulatorResult["action"]) => {
    const t = test(now)
    if (!t) return
    const r: WhatIfSimulatorResult = { action, ...t }
    setAnswer(r)
    onResult?.(r)
  }

  // Answered: a compact record for the chat history.
  if (status === "decided" && answer) {
    const what = ready
      .filter((f) => answer.changed.includes(f.id))
      .map((f) => {
        const value = answer.facts[f.id]
        return `${f.label}: ${value === undefined ? "" : formatFact(value, f.unit, locale)}`
      })
    return (
      <Surface
        data-slot="what-if-simulator"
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
            {answer.action === "right" ? (
              <>
                <CheckIcon aria-hidden className="size-3.5" />
                Right
              </>
            ) : (
              <>
                <XIcon aria-hidden className="size-3.5" />
                Wrong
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
            {rule && <p className={genuiType.meta}>{rule}</p>}
            <p className={genuiType.title}>
              {what.length > 0 ? what.join(" · ") : "The case as it happened"}
            </p>
          </div>
          <OutcomeBadge outcome={outcomeOf(answer.outcomeId)} />
        </div>
      </Surface>
    )
  }

  const verdict = run?.(now)
  const base = run?.(original)
  const outcome = outcomeOf(verdict?.outcomeId)
  const baseOutcome = outcomeOf(base?.outcomeId)
  const changed = changedFacts(now, original)
  const canReset = changed.length > 0 && !locked
  // Every reason the rule can give, stacked, so the card keeps its height.
  const reasons = checks && otherwise ? [...checks, otherwise] : []

  return (
    <MotionConfig reducedMotion="user">
      <Surface
        data-slot="what-if-simulator"
        data-status={status}
        aria-busy={locked}
        aria-labelledby={titleId}
        className={className}
      >
        <SurfaceHeader className="flex-row items-start gap-3">
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <SurfaceTitle id={titleId}>{title}</SurfaceTitle>
            {rule ? (
              <SurfaceDescription className="text-pretty">
                {rule}
              </SurfaceDescription>
            ) : (
              <Skeleton className="my-0.5 h-4 w-64 max-w-full" />
            )}
          </div>
          {/* Off by aria-disabled, so it keeps focus after a reset. */}
          <IconTip
            label={
              canReset
                ? "Back to the real case"
                : streaming
                  ? "Still loading"
                  : "Nothing changed yet"
            }
          >
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Reset to the real case"
              aria-disabled={!canReset}
              className="aria-disabled:cursor-default aria-disabled:opacity-50 aria-disabled:hover:bg-transparent"
              onClick={() => canReset && reset()}
            >
              <RotateCcwIcon aria-hidden />
            </Button>
          </IconTip>
        </SurfaceHeader>

        <div>
          {ready.map((f) => (
            <motion.div
              key={f.id}
              {...genuiStepIn}
              className={cn("border-t border-border py-3", surfaceInset)}
            >
              <Fact
                fact={f}
                value={now[f.id]}
                was={
                  changed.includes(f.id)
                    ? formatFact(f.value, f.unit, locale)
                    : undefined
                }
                locale={locale}
                disabled={locked}
                onChange={(v) => change(f.id, v)}
              />
            </motion.div>
          ))}
          {streaming && ready.length === 0 && (
            <div
              className={cn("border-t border-border py-3", surfaceInset)}
              aria-hidden
            >
              <Skeleton className="h-10 w-full" />
            </div>
          )}
        </div>

        <div
          className={cn(
            "flex min-h-[84px] flex-col justify-center gap-1.5 border-t border-border py-3",
            surfaceInset,
          )}
        >
          {verdict && outcome ? (
            <>
              <div aria-hidden className="flex flex-wrap items-center gap-2">
                <OutcomeBadge outcome={outcome} />
                <span className={genuiType.meta}>
                  {changed.length === 0
                    ? "The case as it happened"
                    : verdict.outcomeId === base?.outcomeId
                      ? "Same as the real case"
                      : `${baseOutcome?.label ?? ""} in the real case`}
                </span>
              </div>
              <div aria-hidden className="grid">
                {reasons.map((r, i) => {
                  const on =
                    i ===
                    (verdict.index < 0 ? reasons.length - 1 : verdict.index)
                  return (
                    <p
                      // biome-ignore lint/suspicious/noArrayIndexKey: the rule's order is fixed
                      key={i}
                      className={cn(
                        "col-start-1 row-start-1 text-[16px] leading-6 font-medium text-pretty transition-opacity duration-200 motion-reduce:transition-none",
                        !on && "invisible opacity-0",
                      )}
                    >
                      {r.because}
                    </p>
                  )
                })}
              </div>
            </>
          ) : (
            <>
              <Skeleton className="h-6 w-24 rounded-full" />
              <Skeleton className="h-5 w-72 max-w-full" />
            </>
          )}
          <p className="sr-only" aria-live="polite">
            {verdict && outcome
              ? [
                  ...ready
                    .filter((f) => changed.includes(f.id))
                    .map(
                      (f) =>
                        `${f.label}: ${formatFact(now[f.id], f.unit, locale)}.`,
                    ),
                  `Outcome: ${outcome.label}.`,
                  verdict.because,
                ].join(" ")
              : ""}
          </p>
        </div>

        {mode === "check" && (
          <SurfaceFooter className="justify-end">
            <Button
              size="sm"
              variant="secondary"
              disabled={!verdict || locked}
              onClick={() => respond("wrong")}
            >
              That's wrong
            </Button>
            <Button
              size="sm"
              disabled={!verdict || locked}
              onClick={() => respond("right")}
            >
              That's right
            </Button>
          </SurfaceFooter>
        )}
      </Surface>
    </MotionConfig>
  )
}

// The Renderer hands this component onDraft.
WhatIfSimulator.genuiDraft = true

function Fact({
  fact,
  value,
  was,
  locale,
  disabled,
  onChange,
}: {
  fact: ReadyFact
  value: FactValue
  /** The value in the real case, when the user changed it. */
  was?: string
  locale: string
  disabled: boolean
  onChange: (value: FactValue) => void
}) {
  const name = (
    <p className="flex min-w-0 flex-wrap items-baseline gap-x-2">
      <span className="min-w-0 text-[14px] leading-[1.6] font-medium break-words">
        {fact.label}
      </span>
      {was !== undefined && <span className={genuiType.meta}>Was {was}</span>}
    </p>
  )

  if (fact.type === "number") {
    const text = formatFact(value, fact.unit, locale)
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-baseline justify-between gap-3">
          {name}
          <span
            aria-hidden
            className="shrink-0 text-[16px] font-medium tabular-nums"
          >
            {text}
          </span>
        </div>
        <SliderPrimitive.Root
          value={[value as number]}
          min={fact.min}
          max={fact.max}
          step={fact.step ?? 1}
          disabled={disabled}
          onValueChange={(v) => onChange(Array.isArray(v) ? v[0] : v)}
          thumbAlignment="edge"
          className="w-full"
        >
          <SliderPrimitive.Control className="relative flex w-full touch-none items-center py-1.5 select-none data-disabled:opacity-50">
            <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-muted dark:bg-white/15">
              <SliderPrimitive.Indicator className="h-full bg-choice" />
            </SliderPrimitive.Track>
            <SliderPrimitive.Thumb
              getAriaLabel={() => fact.label}
              getAriaValueText={() => text}
              className="relative block h-6 w-3 shrink-0 rounded-full bg-brand ring-brand/30 transition-[box-shadow] select-none after:absolute after:-inset-x-4 after:-inset-y-2.5 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden"
            />
          </SliderPrimitive.Control>
        </SliderPrimitive.Root>
      </div>
    )
  }

  const yesNo = fact.type === "yes-no"
  const options = yesNo ? ["Yes", "No"] : (fact.options ?? [])
  const longest = Math.max(...options.map((o) => o.length))
  // Beside the label while the segments stay small, else on their own row.
  const beside = options.length * longest <= 27
  return (
    <div
      className={cn(
        "flex gap-x-4 gap-y-2",
        beside ? "flex-wrap items-center justify-between" : "flex-col",
      )}
    >
      {name}
      <Segmented
        label={fact.label}
        fit={beside}
        disabled={disabled}
        value={yesNo ? (value ? "Yes" : "No") : String(value)}
        options={options.map((o) => ({ value: o, label: o }))}
        onChange={(o) => onChange(yesNo ? o === "Yes" : o)}
      />
    </div>
  )
}

function OutcomeBadge({ outcome }: { outcome?: WhatIfOutcome }) {
  if (!outcome) return null
  return <Badge variant={outcome.tone ?? "info"}>{outcome.label}</Badge>
}
