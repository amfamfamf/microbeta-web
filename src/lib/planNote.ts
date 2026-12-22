/**
 * "Your input" on the plan page: one free-text note (up to 1000 characters) that the plan builder reads. Pure helpers here;
 * the two calls (`loadPlanNote`, `savePlanNote`) are the only place that knows the backend's shape.
 * Not in the analytics events: the text is personal.
 */
export const NOTE_MAX = 1000

export const PLAN_NOTE_PLACEHOLDER = 'Anything else we should know? e.g. I only have 45 minutes, I want to focus on crimps.'

/** The text as it is stored: Windows line breaks to \n, outer spaces and blank lines at the ends removed. */
export const cleanNote = (s: string): string => s.replace(/\r\n?/g, '\n').trim()

export interface NoteState {
  count: number
  over: boolean
  dirty: boolean
  canSave: boolean
}

/** Counter and button state: `saved` is the last stored text. A note over the limit cannot be saved; clearing a saved note can. */
export function noteState(text: string, saved: string): NoteState {
  const count = text.length
  const over = count > NOTE_MAX
  const dirty = cleanNote(text) !== cleanNote(saved)
  return { count, over, dirty, canSave: dirty && !over }
}

/** What the backend call returns: `rebuilding` = the plan is being rebuilt from the new note (the plan page then shows its loader until the new plan row arrives). */
export interface NoteSaved {
  rebuilding: boolean
}
