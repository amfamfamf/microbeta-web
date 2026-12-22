/**
 * Feature flags (one place). Each one is on or off in this file; its comment says what it gates.
 */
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
 * TENSION_ON = true (2026-12-21; BE v1.81 deployed): the "Tension" strength area (Moon board,
 * Kilter board, Tension board), saved as `strength_tests.moon_board_v`, `kilter_board_v`, `board_other_v` (V grade, whole 0-17).
 * Off = the area is hidden and the keys are never sent (a save with an unknown key fails the DB check).
 */
export const TENSION_ON = true

/**
 * CAMPUS_FEET_ON = true (2026-12-21; v1.81 deployed): the "Feet off / Feet on" control for the campus test, saved as
 * `strength_tests.campus_feet` (1 = on; omitted = off). Off = hidden and never sent.
 */
export const CAMPUS_FEET_ON = true

/**
 * USER_INPUT_ON = true (2026-12-21; v1.81 deployed): the "Your input" note on the plan page
 * (`profiles.user_input`). Off = hidden: reading or writing a column that does not exist fails.
 */
export const USER_INPUT_ON = true

/**
 * SCORE_BODY_ON = true (2026-12-21; BE body-based /strength/score deployed): the grades follow what the user types
 * (about 250 ms after the last keystroke, stale requests aborted), scored from the posted values without saving. Off = the
 * grades follow the saved profile only (autosave, then score).
 */
export const SCORE_BODY_ON = true

/**
 * V182_ON = true (2026-12-21; BE v1.82 deployed): the secondary limiter ("Second focus" in Why this plan fits you,
 * "Also: ..." in the estimate card), the week 8 "after two easy days" wording, and the week 9 "Retest in" line (`retest_data`).
 * Off = none of them show (the fields are ignored).
 */
export const V182_ON = true

/**
 * CAMPUS_V2_ON = true (2026-12-22; BE v1.84 deployed): two campus fields under Power, "Campus board, 20 mm" and "Campus board,
 * 30 mm", each a dropdown of the 11 moves (feet on / off is part of the first two), saved as `strength_tests.campus_20_level` and
 * `campus_30_level` (whole 0-10). The rung-size and Feet chips and the old single campus field are gone while it is on. The power
 * area scores the better of the two (backend). Off = the single campus field with its chips (v1.60/v1.81).
 */
export const CAMPUS_V2_ON = true

/**
 * IGNORE_ATTEMPTS_ON = false until BE v1.87 is deployed (MAIN says when): the "Ignore recent attempts" switch on the plan page
 * (`profiles.ignore_recent_attempts`, default true; missing = true). Off = hidden: a column that does not exist fails.
 */
export const IGNORE_ATTEMPTS_ON = false
