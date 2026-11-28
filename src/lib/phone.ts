/**
 * Phone in E.164 (+ then 7–15 digits), or null when it is not valid. Spaces, dashes, dots and brackets are dropped.
 * 10 digits = a US/Canada number (+1). 11 digits starting with 1 = the same number with its country code. A leading +
 * is kept as typed.
 */
export function toE164(raw: string): string | null {
  const s = raw.replace(/[\s\-().]/g, '')
  let out = s
  if (/^\d{10}$/.test(s)) out = `+1${s}`
  else if (/^1\d{10}$/.test(s)) out = `+${s}`
  return /^\+[1-9]\d{6,14}$/.test(out) ? out : null
}
