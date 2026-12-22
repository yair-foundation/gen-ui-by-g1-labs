"use client"

import * as React from "react"
import { CheckIcon, XIcon } from "lucide-react"
import { MotionConfig, motion } from "motion/react"

import { cn } from "@/lib/utils"
import { genuiStepIn } from "@/components/genui/genui-motion"
import {
  Skeleton,
  Surface,
  SurfaceDescription,
  SurfaceHeader,
  SurfaceTitle,
  genuiType,
  surfaceInset,
} from "@/components/genui/surface"

import type {
  EvidenceState,
  EvidenceStep,
  EvidenceTrailInput,
} from "./evidence-trail.schema"

export type EvidenceTrailStatus = "streaming" | "ready"

export type EvidenceTrailProps = Partial<Omit<EvidenceTrailInput, "steps">> & {
  /** Steps may be partial while the tool call streams. */
  steps?: Partial<EvidenceStep>[]
  /** Lifecycle, controlled by the host. */
  status?: EvidenceTrailStatus
  className?: string
}

type ReadyStep = Partial<EvidenceStep> &
  Pick<EvidenceStep, "id" | "label" | "state">

const NO_STEPS: Partial<EvidenceStep>[] = []

/** What each state is called. 'Known' is only spoken: its source says it. */
const STATE_LABEL: Record<EvidenceState, string> = {
  known: "Known",
  "ruled-out": "Didn't happen",
  unknown: "Not known",
}

export function EvidenceTrail({
  title,
  question,
  steps = NO_STEPS,
  finding,
  status = "ready",
  className,
}: EvidenceTrailProps) {
  const titleId = React.useId()
  const streaming = status === "streaming"
  const ready = steps.filter((s): s is ReadyStep =>
    Boolean(s.id && s.label && s.state),
  )

  return (
    <MotionConfig reducedMotion="user">
      <Surface
        data-slot="evidence-trail"
        data-status={status}
        aria-busy={streaming}
        aria-labelledby={titleId}
        className={className}
      >
        <SurfaceHeader>
          <SurfaceTitle id={titleId}>{title}</SurfaceTitle>
          {question && <SurfaceDescription>{question}</SurfaceDescription>}
        </SurfaceHeader>

        <div
          className={cn("@container border-t border-border py-3", surfaceInset)}
        >
          {ready.length === 0 ? (
            <Skeleton className="h-16 w-full @xl:h-24" />
          ) : (
            <ol className="flex flex-col @xl:flex-row">
              {ready.map((s, i) => (
                <motion.li
                  key={s.id}
                  {...genuiStepIn}
                  className="relative flex min-w-0 gap-3 not-last:pb-4 @xl:flex-1 @xl:flex-col @xl:items-center @xl:gap-2 @xl:px-2 @xl:not-last:pb-0 @xl:text-center"
                >
                  {i < ready.length - 1 && (
                    <Link known={ready[i + 1].state === "known"} />
                  )}
                  <Node state={s.state} />
                  <Step step={s} />
                </motion.li>
              ))}
            </ol>
          )}
        </div>

        <div
          className={cn(
            "border-t border-border py-3 text-[16px] leading-6 font-medium text-pretty",
            surfaceInset,
          )}
        >
          {finding && !streaming ? (
            <p>{finding}</p>
          ) : (
            <Skeleton className="h-6 w-72 max-w-full" />
          )}
        </div>
      </Surface>
    </MotionConfig>
  )
}

/**
 * The line to the next step. Solid while that step is known, dashed from where
 * the evidence stops. Runs across on wide cards, where every step has the same
 * width, and down on narrow ones.
 */
function Link({ known }: { known: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute top-[30px] bottom-1.5 left-[11px] border-l-2 border-foreground/50 @xl:top-[11px] @xl:-right-[calc(50%-18px)] @xl:bottom-auto @xl:left-[calc(50%+18px)] @xl:border-t-2 @xl:border-l-0",
        !known && "border-dashed",
      )}
    />
  )
}

/** Shape carries the state: a filled check, a crossed ring, a dashed ring. */
function Node({ state }: { state: EvidenceState }) {
  return (
    <span
      aria-hidden
      className={cn(
        "relative flex size-6 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold",
        state === "known" && "bg-foreground text-background",
        state === "ruled-out" && "border-2 border-foreground/70",
        state === "unknown" &&
          "border-2 border-dashed border-foreground/50 text-foreground",
      )}
    >
      {state === "known" ? (
        <CheckIcon className="size-3.5" strokeWidth={3} />
      ) : state === "ruled-out" ? (
        <XIcon className="size-3.5" strokeWidth={3} />
      ) : (
        "?"
      )}
    </span>
  )
}

function Step({ step }: { step: ReadyStep }) {
  const { label, state, detail, source } = step
  return (
    <div className="min-w-0 pt-px @xl:w-full @xl:pt-0">
      <p className={cn(genuiType.title, "break-words text-balance")}>{label}</p>
      <p
        className={cn(
          genuiType.body,
          "font-medium",
          state === "known" && "sr-only",
        )}
      >
        {STATE_LABEL[state]}
      </p>
      {detail && (
        <p className={cn(genuiType.meta, "text-pretty @xl:text-balance")}>
          {detail}
        </p>
      )}
      {source?.name && (
        <p className={cn(genuiType.meta, "break-words")}>
          <span className="sr-only">Source: </span>
          {source.url ? (
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm text-foreground underline decoration-foreground/30 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {source.name}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            source.name
          )}
        </p>
      )}
    </div>
  )
}
