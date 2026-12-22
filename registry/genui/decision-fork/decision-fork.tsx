"use client"

import * as React from "react"
import { CheckIcon, CircleHelpIcon } from "lucide-react"
import { MotionConfig, motion } from "motion/react"

import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { RadioMark, genuiStepIn } from "@/components/genui/genui-motion"
import { WhyDisabled } from "@/components/genui/hint"
import {
  Skeleton,
  Surface,
  SurfaceFooter,
  SurfaceHeader,
  SurfaceTitle,
  genuiType,
  surfaceInset,
} from "@/components/genui/surface"

import type {
  DecisionForkDraft,
  DecisionForkInput,
  DecisionForkResult,
  DecisionPath,
} from "./decision-fork.schema"

export type DecisionForkStatus =
  | "streaming"
  | "ready"
  | "submitting"
  | "decided"

export type DecisionForkProps = Partial<Omit<DecisionForkInput, "paths">> & {
  /** Paths may be partial while the tool call streams. */
  paths?: Partial<DecisionPath>[]
  /**
   * Lifecycle, controlled by the host. When omitted, the component tracks the
   * user's decision itself.
   */
  status?: DecisionForkStatus
  /** Called once with the user's answer. */
  onResult?: (result: DecisionForkResult) => void
  /** Called on every pick, before a decision. */
  onDraft?: (draft: DecisionForkDraft) => void
  /** An answer from history. Renders it and never calls onResult. */
  result?: DecisionForkResult
  className?: string
}

const NO_PATHS: Partial<DecisionPath>[] = []

export function DecisionFork({
  title,
  question,
  paths = NO_PATHS,
  currentId,
  status: statusProp,
  onResult,
  onDraft,
  result,
  className,
}: DecisionForkProps) {
  const baseId = React.useId()
  const titleId = `${baseId}-title`
  const [picked, setPicked] = React.useState<string | null>(null)
  const [answer, setAnswer] = React.useState<DecisionForkResult | null>(
    result ?? null,
  )

  // A host-provided "ready" (or nothing) yields to the user's decision.
  const status: DecisionForkStatus =
    answer && (statusProp === undefined || statusProp === "ready")
      ? "decided"
      : (statusProp ?? "ready")
  const streaming = status === "streaming"
  const locked = streaming || status === "submitting"
  const ready = paths.filter((p) => p.id && p.label)

  const respond = (r: DecisionForkResult) => {
    setAnswer(r)
    onResult?.(r)
  }

  // Decided: a compact record for the chat history.
  if (status === "decided" && answer) {
    const chosen =
      answer.action === "choose"
        ? ready.find((p) => p.id === answer.pathId)
        : undefined
    return (
      <Surface
        data-slot="decision-fork"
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
            <p className={genuiType.title}>
              {answer.action === "unsure"
                ? "No path chosen"
                : (chosen?.label ?? answer.pathId)}
            </p>
          </div>
          <Outcome outcome={chosen?.outcome} />
        </div>
      </Surface>
    )
  }

  // Hold two places from the start, so the fork doesn't redraw as paths land.
  const count = Math.max(2, ready.length)
  const at = ready.findIndex((p) => p.id === picked)

  return (
    <MotionConfig reducedMotion="user">
      <Surface
        data-slot="decision-fork"
        data-status={status}
        aria-busy={locked}
        aria-labelledby={titleId}
        className={className}
      >
        <SurfaceHeader>
          <SurfaceTitle id={titleId}>{title}</SurfaceTitle>
        </SurfaceHeader>

        <fieldset
          className={cn(
            "@container min-w-0 border-t border-border py-3",
            surfaceInset,
          )}
        >
          <legend className="float-left w-full text-[16px] leading-6 font-medium text-pretty @lg:text-center">
            {question ?? <Skeleton className="h-6 w-56 @lg:mx-auto" />}
          </legend>
          <div className="clear-both">
            <Branches count={count} at={at} />
            {/* The gutter is inside the columns, so the branches land on their centres. */}
            <div
              className={cn(
                "flex flex-col pt-3 @lg:-mx-1.5 @lg:grid @lg:pt-0",
                count > 2 ? "@lg:grid-cols-3" : "@lg:grid-cols-2",
              )}
            >
              {ready.map((p, i) => (
                <motion.div
                  key={p.id}
                  {...genuiStepIn}
                  className="relative not-last:pb-3 @lg:px-1.5 @lg:not-last:pb-0"
                >
                  <Rail last={i === count - 1} />
                  <Path
                    path={p}
                    name={`${baseId}-path`}
                    current={p.id === currentId}
                    checked={p.id === picked}
                    disabled={locked}
                    onPick={() => {
                      if (!p.id) return
                      setPicked(p.id)
                      onDraft?.({ action: "choose", pathId: p.id })
                    }}
                  />
                </motion.div>
              ))}
              {streaming &&
                Array.from({ length: count - ready.length }, (_, i) => (
                  <div
                    // biome-ignore lint/suspicious/noArrayIndexKey: identical placeholders
                    key={`waiting-${i}`}
                    aria-hidden
                    className="flex gap-3 not-last:pb-3 @lg:flex-col @lg:items-center @lg:px-1.5 @lg:not-last:pb-0"
                  >
                    <Skeleton className="size-6 rounded-full" />
                    <Skeleton className="h-32 w-full rounded-[10px]" />
                  </div>
                ))}
            </div>
          </div>
        </fieldset>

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
                  : "Pick a path first"
            }
          >
            <Button
              size="sm"
              disabled={!picked || locked}
              onClick={() => {
                if (picked) respond({ action: "choose", pathId: picked })
              }}
            >
              Confirm path
            </Button>
          </WhyDisabled>
        </SurfaceFooter>
      </Surface>
    </MotionConfig>
  )
}

// The Renderer hands this component onDraft.
DecisionFork.genuiDraft = true

/**
 * Wide cards: the question splits and one branch runs to each path. Every
 * branch is the same line, so none looks like the main road.
 */
function Branches({ count, at }: { count: number; at: number }) {
  const line = (i: number, on: boolean) => {
    const x = ((i + 0.5) / count) * 100
    const side = x < 49 ? "left" : x > 51 ? "right" : "middle"
    return (
      <span
        key={`${i}-${on}`}
        className={cn(
          "absolute inset-0 transition-opacity duration-200 motion-reduce:transition-none",
          on ? "z-10 border-choice" : "border-border",
          on && at !== i && "opacity-0",
        )}
      >
        <span className="absolute top-0 left-1/2 h-3 -translate-x-1/2 border-l-2 border-inherit" />
        <span
          className={cn(
            "absolute top-[11px] bottom-0 border-inherit",
            side === "left" && "rounded-tl-[10px] border-t-2 border-l-2",
            side === "right" && "rounded-tr-[10px] border-t-2 border-r-2",
            side === "middle" && "-translate-x-1/2 border-l-2",
          )}
          style={
            side === "left"
              ? { left: `calc(${x}% - 1px)`, right: "calc(50% - 1px)" }
              : side === "right"
                ? { left: "calc(50% - 1px)", right: `calc(${100 - x}% - 1px)` }
                : { left: "50%" }
          }
        />
      </span>
    )
  }
  const paths = Array.from({ length: count }, (_, i) => i)
  return (
    <div aria-hidden className="relative mt-2 hidden h-8 @lg:-mx-1.5 @lg:block">
      {paths.map((i) => line(i, false))}
      {paths.map((i) => line(i, true))}
    </div>
  )
}

/**
 * Narrow cards: the branches become one line down the left. It stays neutral,
 * because the way to a later path runs past the ones before it.
 */
function Rail({ last }: { last: boolean }) {
  return (
    <span aria-hidden className="@lg:hidden">
      <span className="absolute -top-3 left-[11px] h-7 w-0.5 bg-border" />
      {!last && (
        <span className="absolute top-4 bottom-3 left-[11px] w-0.5 bg-border" />
      )}
    </span>
  )
}

function Path({
  path,
  name,
  current,
  checked,
  disabled,
  onPick,
}: {
  path: Partial<DecisionPath>
  name: string
  current: boolean
  checked: boolean
  disabled: boolean
  onPick: () => void
}) {
  const id = React.useId()
  return (
    <label className="group/path flex h-full cursor-pointer gap-3 select-none has-disabled:cursor-default @lg:flex-col">
      <input
        type="radio"
        name={name}
        value={path.id}
        checked={checked}
        disabled={disabled}
        onChange={onPick}
        aria-labelledby={`${id}-label`}
        aria-describedby={`${id}-more`}
        className="peer sr-only"
      />
      <span className="z-10 flex shrink-0 justify-center pt-1 @lg:pt-0">
        <RadioMark checked={checked} className="bg-card" />
      </span>
      <span
        className={cn(
          "flex min-h-11 min-w-0 flex-1 flex-col gap-2 rounded-[10px] border border-border px-3 py-2.5 transition-colors",
          checked
            ? "border-choice ring-2 ring-choice ring-inset"
            : "group-hover/path:bg-muted/60 group-has-disabled/path:bg-transparent dark:group-hover/path:bg-white/5",
          // An outline, so the focus ring sits outside the selected edge.
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring",
        )}
      >
        <span
          id={`${id}-label`}
          className="flex flex-wrap items-center gap-x-2 gap-y-1"
        >
          <span className={cn(genuiType.title, "min-w-0 break-words")}>
            {path.label}
          </span>
          {current && <Badge variant="info">Current</Badge>}
        </span>
        <span id={`${id}-more`} className="flex flex-1 flex-col gap-2">
          {path.meaning && (
            <span className={genuiType.meta}>{path.meaning}</span>
          )}
          {path.effects && path.effects.length > 0 && (
            <span className="flex flex-col gap-1">
              {path.effects.map((e) => (
                <span key={e} className={cn(genuiType.body, "flex gap-2")}>
                  <span
                    aria-hidden
                    className="mt-[8px] size-1 shrink-0 rounded-full bg-muted-foreground"
                  />
                  <span className="min-w-0 break-words text-pretty">{e}</span>
                </span>
              ))}
            </span>
          )}
          {path.outcome && (
            <span className="mt-auto pt-1">
              <Outcome outcome={path.outcome} />
            </span>
          )}
        </span>
      </span>
    </label>
  )
}

function Outcome({ outcome }: { outcome?: DecisionPath["outcome"] }) {
  if (!outcome?.label) return null
  return <Badge variant={outcome.tone ?? "info"}>{outcome.label}</Badge>
}
