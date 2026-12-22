/** Curly and straight quotes, and odd spaces, count as the same character. */
const fold = (s: string) =>
  s
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u00a0\u202f]/g, " ")

/** Whether the phrase occurs in the quote, word for word. */
export function hasPhrase(quote: string, phrase: string) {
  return phrase.trim() !== "" && fold(quote).includes(fold(phrase))
}

export type QuotePart = { text: string; marked: boolean }

/**
 * The quote cut into plain and marked parts. Overlapping phrases merge, and a
 * phrase that isn't in the quote (or hasn't fully arrived) is skipped. The
 * parts always join back to the quote.
 */
export function splitQuote(quote: string, phrases: string[] = []): QuotePart[] {
  const text = fold(quote)
  const marked = new Array<boolean>(quote.length).fill(false)
  for (const phrase of phrases) {
    if (!phrase?.trim()) continue
    const at = text.indexOf(fold(phrase))
    if (at >= 0) marked.fill(true, at, at + phrase.length)
  }
  const parts: QuotePart[] = []
  for (let i = 0; i < quote.length; i++) {
    const last = parts[parts.length - 1]
    if (last && last.marked === marked[i]) last.text += quote[i]
    else parts.push({ text: quote[i], marked: marked[i] })
  }
  return parts
}

/** 'Mar 2024' for '2024-03' or '2024-03-18'; undefined for anything else. */
export function formatEdition(date: string | undefined, locale: string) {
  const m = /^(\d{4})-(\d{2})(?:-\d{2})?$/.exec(date ?? "")
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return undefined
  return new Intl.DateTimeFormat(locale, {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1))
}
