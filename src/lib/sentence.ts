/**
 * Display helper: API text often starts its sentences in lowercase ("keep the finger straight, then slowly bend ...").
 * `sentenceCase` capitalises ONLY the first letter of the text and of each following sentence. It never lowercases anything,
 * so acronyms and units ("COG", "V7", "mm", "lb") stay as they are. Text that starts with a number ("1-2-3-4", "3 sets")
 * is left alone. Pure, node-tested.
 */
const OPENERS = /^[\s"'“‘([{*\-–—•]+/u
/** Lowercase words that are units or abbreviations, not the first word of a sentence. */
const KEEP = new Set(['lb', 'lbs', 'kg', 'mm', 'cm', 'm', 's', 'sec', 'min', 'x', 'rm', 'e.g', 'i.e', 'vs', 'etc'])
/** Text before a "." that does not end a sentence. */
const ABBR = /(?:\be\.g|\bi\.e|\bvs|\betc|\bapprox|\bmin|\bmax|\bsec)\.$/iu

const upFirst = (s: string): string => {
  const ch = String.fromCodePoint(s.codePointAt(0)!)
  return ch !== ch.toUpperCase() ? ch.toUpperCase() + s.slice(ch.length) : s
}

/** Capitalise a word at the start of `s` unless it is a unit or an abbreviation. */
const start = (s: string): string => {
  const word = /^\p{L}[\p{L}'’.]*/u.exec(s)?.[0]
  if (!word) return s // a number or a symbol
  if (KEEP.has(word.toLowerCase().replace(/\.$/, ''))) return s
  return upFirst(s)
}

export function sentenceCase(text: string): string {
  if (!text) return text
  const lead = OPENERS.exec(text)?.[0] ?? ''
  const head = lead + start(text.slice(lead.length))
  // Each following sentence: ". " / "! " / "? " (and a closing quote), then a lowercase word.
  return head.replace(/([.!?]["')\]”’]?)(\s+)(\p{Ll}[^\s]*)/gu, (m, end: string, gap: string, word: string, offset: number) => {
    if (end === '.' && ABBR.test(head.slice(0, offset + 1))) return m
    return end + gap + start(word)
  })
}
