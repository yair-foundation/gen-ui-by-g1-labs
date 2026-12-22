"use client"

import * as React from "react"
import { MotionConfig, motion } from "motion/react"

import { cn } from "@/lib/utils"
import { genuiStepIn } from "@/components/genui/genui-motion"
import { useGenUILocale } from "@/components/genui/locale"
import {
  Skeleton,
  Surface,
  SurfaceDescription,
  SurfaceHeader,
  SurfaceTitle,
  genuiType,
  surfaceInset,
} from "@/components/genui/surface"

import { formatEdition, splitQuote } from "./source-comparison-utils"
import type {
  ComparedSource,
  SourceComparisonInput,
} from "./source-comparison.schema"

export type SourceComparisonStatus = "streaming" | "ready"

export type SourceComparisonProps = Partial<
  Omit<SourceComparisonInput, "sources">
> & {
  /** Sources may be partial while the tool call streams. */
  sources?: Partial<ComparedSource>[]
  /** Lifecycle, controlled by the host. */
  status?: SourceComparisonStatus
  className?: string
}

const NO_SOURCES: Partial<ComparedSource>[] = []

export function SourceComparison({
  title,
  summary,
  sources = NO_SOURCES,
  effect,
  status = "ready",
  className,
}: SourceComparisonProps) {
  const titleId = React.useId()
  const streaming = status === "streaming"
  const ready = sources.filter((s) => s.id && s.name && s.quote)
  // Hold both places from the start, so the columns don't move as they fill.
  const waiting = streaming ? Math.max(0, 2 - ready.length) : 0
  const three = ready.length + waiting > 2

  return (
    <MotionConfig reducedMotion="user">
      <Surface
        data-slot="source-comparison"
        data-status={status}
        aria-busy={streaming}
        aria-labelledby={titleId}
        className={className}
      >
        <SurfaceHeader>
          <SurfaceTitle id={titleId}>{title}</SurfaceTitle>
          {summary && <SurfaceDescription>{summary}</SurfaceDescription>}
        </SurfaceHeader>

        <div className="@container border-t border-border">
          <ul
            className={cn(
              "grid",
              three ? "@2xl:grid-cols-3" : "@lg:grid-cols-2",
            )}
          >
            {ready.map((s) => (
              <motion.li
                key={s.id}
                {...genuiStepIn}
                className={cn(CELL, three ? CELL_3 : CELL_2)}
              >
                <Source source={s} />
              </motion.li>
            ))}
            {Array.from({ length: waiting }, (_, i) => (
              <li
                // biome-ignore lint/suspicious/noArrayIndexKey: identical placeholders
                key={`waiting-${i}`}
                aria-hidden
                className={cn(CELL, CELL_2)}
              >
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-10 w-48" />
              </li>
            ))}
          </ul>
        </div>

        {effect && (
          <p
            className={cn(
              "border-t border-border py-3 text-[16px] leading-6 font-medium text-pretty",
              surfaceInset,
            )}
          >
            {effect}
          </p>
        )}
      </Surface>
    </MotionConfig>
  )
}

const CELL =
  "flex min-w-0 flex-col gap-3 border-border px-3 py-3 not-first:border-t"
const CELL_2 = "@lg:not-first:border-t-0 @lg:not-first:border-l"
const CELL_3 = "@2xl:not-first:border-t-0 @2xl:not-first:border-l"

function Source({ source }: { source: Partial<ComparedSource> }) {
  const locale = useGenUILocale()
  const { name, locator, date, url, quote = "", phrases, reading } = source
  const meta = [locator, formatEdition(date, locale)].filter(Boolean)
  const clash = splitQuote(quote, phrases)
  return (
    <>
      <div>
        <p className={cn(genuiType.title, "break-words")}>
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noreferrer"
              className="rounded-sm underline decoration-foreground/30 underline-offset-4 outline-none hover:decoration-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              {name}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ) : (
            name
          )}
        </p>
        {meta.length > 0 && (
          <p className={genuiType.meta}>{meta.join(" · ")}</p>
        )}
      </div>
      <blockquote
        cite={url}
        className="text-[16px] leading-[1.6] break-words text-pretty"
      >
        {"“"}
        {clash.map((part, i) =>
          part.marked ? (
            <mark
              // biome-ignore lint/suspicious/noArrayIndexKey: parts of one fixed string
              key={i}
              className="rounded-sm bg-foreground/10 box-decoration-clone px-0.5 font-semibold text-foreground"
            >
              {part.text}
            </mark>
          ) : (
            part.text
          ),
        )}
        {"”"}
      </blockquote>
      {reading && (
        <div className="mt-auto">
          <p className={genuiType.label}>Means</p>
          <p className={genuiType.title}>{reading}</p>
        </div>
      )}
    </>
  )
}
