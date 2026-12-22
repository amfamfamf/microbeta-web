/**
 * Feature flags (one place).
 *
 * WAITLIST_ON = false (2026-12-17): the waitlist and the invite check are off. Everyone can sign in with Google and use
 * the app. Nothing was deleted: set it to true to bring back "Join waitlist", /waitlisted, the "Already invited? Log in"
 * link and the `invites` check. The backend gate (`is_invited`) must match the flag: with the flag off, the backend must
 * let every signed-in user in.
 */
export const WAITLIST_ON = false

/**
 * TRAIN_DAYS_ON = true (2026-12-17; the column is live): the "Days you can train" weekday picker in Profile → About you, saved as
 * `profiles.train_days` (v1.56, a list of weekday numbers, 0 = Mon). It stays false until the backend migration that adds
 * the column is live: a save that sends an unknown column fails. With the flag off the picker is hidden and `train_days`
 * is never sent.
 */
export const TRAIN_DAYS_ON = true

/**
 * EQUIPMENT_ON = true (2026-12-17; the column is live): the "What you can use" chips in Profile → About you, saved as `profiles.equipment`
 * (v1.56+, text[]: gym, hangboard, board, campus, weights). Off until the backend column is live: a save that sends an
 * unknown column fails. Off = hidden and `equipment` is never sent.
 */
export const EQUIPMENT_ON = true

/**
 * EDGE_ON = true (2026-12-17; v1.60; the migration is live): the edge-size chips for the max hang (20 / 25 / 30 / 35 mm) and the 30 mm campus rung in
 * Profile → Strength, saved as `strength_tests.finger_edge_mm` and `campus_rung_mm`. Was false until the DB migration was live: a save with
 * the new keys failed the DB check before that. Off = the chips are hidden and the keys are never sent. (The
 * +/− sign for assisted weights does not depend on it.)
 */
export const EDGE_ON = true

/**
 * REPEATERS_EDGE_ON = true (2026-12-21; BE v1.77 is live and the migration is applied): the edge-size chips above the repeaters input,
 * saved as `strength_tests.repeaters_edge_mm` (20, 25, 30, 35). Was false until the migration was live: a save with the key failed the DB check.
 * Off = the chips are hidden and the key is never sent.
 */
export const REPEATERS_EDGE_ON = true

/**
 * TENSION_ON = false (2026-12-21; BE contract v1.81, not deployed, migration not pushed): the "Tension" strength area (Moon board,
 * Kilter board, other board), saved as `strength_tests.moon_board_v`, `kilter_board_v`, `board_other_v` (V grade, whole 0-17).
 * Off = the area is hidden and the keys are never sent (a save with an unknown key fails the DB check).
 */
export const TENSION_ON = false

/**
 * CAMPUS_FEET_ON = false (2026-12-21; v1.81, not deployed): the "Feet off / Feet on" control for the campus test, saved as
 * `strength_tests.campus_feet` (1 = on; omitted = off). Off = hidden and never sent.
 */
export const CAMPUS_FEET_ON = false

/**
 * USER_INPUT_ON = false (2026-12-21; v1.81, not deployed, migration not pushed): the "Your input" note on the plan page
 * (`profiles.user_input`). Off = hidden: reading or writing a column that does not exist fails.
 */
export const USER_INPUT_ON = false

/**
 * SCORE_BODY_ON = false (2026-12-21; BE body-based /strength/score, not deployed): the grades follow what the user types
 * (about 250 ms after the last keystroke, stale requests aborted), scored from the posted values without saving. Off = the
 * grades follow the saved profile only (autosave, then score).
 */
export const SCORE_BODY_ON = false
