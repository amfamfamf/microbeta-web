import assert from 'node:assert/strict'
import { test } from 'node:test'
import { gapTone, barFill, gradeNumber, gradeSections, sharedMax, sortByGrade, areaOrder } from './gradeBars.ts'

test('sharedMax is the smallest top grade, default V10, at least V3', () => {
  assert.equal(sharedMax([{ max_grade: 'V13+' }, { max_grade: 'V11+' }, { max_grade: 'V10+' }]), 10)
  assert.equal(sharedMax([{ max_grade: 'V13+' }, { max_grade: 'V12' }]), 12)
  assert.equal(sharedMax([{}, { max_grade: null }]), 10)
  assert.equal(sharedMax(null), 10)
  assert.equal(sharedMax([{ max_grade: 'V1' }]), 3)
})
test('gradeNumber reads V grades only', () => {
  assert.equal(gradeNumber('V10+'), 10)
  assert.equal(gradeNumber('below V3'), null)
  assert.equal(gradeNumber(5), null)
})
test('barFill: one section per grade, whole sections only', () => {
  assert.equal(barFill('V1', 10), 0.1)
  assert.equal(barFill('V5', 10), 0.5)
  assert.equal(barFill('V12', 10), 1) // above the scale end: full
  assert.equal(barFill('below V3', 10), 0.2)
  assert.equal(barFill('??', 10), 0)
  assert.equal(gradeSections('V10+'), 10)
})
test('sortByGrade: lowest first, unrated last, stable', () => {
  const a = [{ n: 'a', g: 'V6' }, { n: 'b', g: null }, { n: 'c', g: 'below V3' }, { n: 'd', g: 'V6' }, { n: 'e', g: 'V3' }]
  assert.deepEqual(sortByGrade(a, (x) => x.g).map((x) => x.n), ['c', 'e', 'a', 'd', 'b'])
})

test('sharedMax uses the backend scale_max_grade only when no area has a top grade', () => {
  assert.equal(sharedMax([], 'V11+'), 11)
  assert.equal(sharedMax(undefined, 'V13+'), 13)
  assert.equal(sharedMax([{ max_grade: 'V13+' }], null), 13)
})

test('scales V10, V12, V13 (sections = grades on the scale)', () => {
  assert.equal(sharedMax([{ area: 'power', max_grade: 'V10+' }, { area: 'max', max_grade: 'V13+' }]), 10)
  assert.equal(sharedMax([{ area: 'power', max_grade: 'V13+' }, { area: 'power_endurance', max_grade: 'V12' }]), 12)
  assert.equal(sharedMax([{ area: 'power', max_grade: 'V13+' }, { area: 'max', max_grade: 'V13+' }]), 13)
})

test('campus 30 mm alone does not shorten the scale: Power counts as V13+ (until BE v1.85)', () => {
  const areas = [{ area: 'power', max_grade: 'V12+', tests: ['campus_30_level'] }, { area: 'max', max_grade: 'V13+', tests: ['finger_1rm_added_kg'] }]
  assert.equal(sharedMax(areas, 'V12+'), 13)
  // a real V12 limit elsewhere still wins
  assert.equal(sharedMax([...areas, { area: 'power_endurance', max_grade: 'V12+', tests: ['four_by_four_grade'] }], 'V12+'), 12)
  // Power without campus 30 keeps its own top
  assert.equal(sharedMax([{ area: 'power', max_grade: 'V12+', tests: ['campus_level'] }]), 12)
})

test('gapTone: at or above the estimate = success, 1 below = warning, 2+ = danger, unknown = null', () => {
  assert.equal(gapTone('V6', 'V5')?.tone, 'success')
  assert.equal(gapTone('V5', 'V5')?.words, 'on target')
  assert.equal(gapTone('V4', 'V5')?.tone, 'warning')
  assert.equal(gapTone('V3', 'V5')?.tone, 'danger')
  assert.equal(gapTone('below V3', 'V3')?.tone, 'warning') // below V3 counts as 2
  assert.equal(gapTone('below V3', 'V5')?.tone, 'danger')
  assert.equal(gapTone('V10+', 'V10')?.tone, 'success')
  assert.equal(gapTone('V4', null), null)
  assert.equal(gapTone('??', 'V5'), null)
})

test('barFill on 13 sections: grade Vn fills exactly n whole sections (progress is not shown)', () => {
  const sections = (g: string) => Math.round(barFill(g, 13) * 13 * 1e9) / 1e9
  assert.deepEqual(['V3', 'V4', 'V10', 'V13', 'V13+', 'below V3'].map(sections), [3, 4, 10, 13, 13, 2])
})

test('areaOrder: lowest grade first, unrated last, ties keep the list order (shared by profile and editor)', () => {
  const keys = ['general', 'max', 'power', 'power_endurance', 'tension'] as const
  const rated = [
    { area: 'max', grade: 'V5' },
    { area: 'general', grade: 'V3' },
    { area: 'power', grade: 'V5' },
    { area: 'power_endurance', grade: 'below V3' },
  ]
  assert.deepEqual(areaOrder(keys, rated), ['power_endurance', 'general', 'max', 'power', 'tension'])
  assert.deepEqual(areaOrder(keys, undefined), [...keys]) // nothing rated: the list order
  assert.deepEqual(areaOrder(keys, [{ area: 'tension', grade: 'V4' }]), ['tension', 'general', 'max', 'power', 'power_endurance'])
})

test('areaOrder (v1.97): every editor section stays, rated or not (Tension and Board climbing always have inputs)', async () => {
  const { areaOrder } = await import('./gradeBars.ts')
  const { TEST_AREAS } = await import('./profile.ts')
  const keys = TEST_AREAS.map((t) => t.area)
  assert.equal(areaOrder(keys, [{ area: 'max', grade: 'V4' }]).length, 7)
  assert.equal(areaOrder(keys, null).length, 7)
  assert.ok(areaOrder(keys, undefined).includes('tension') && areaOrder(keys, undefined).includes('board'))
  assert.deepEqual(TEST_AREAS.find((t) => t.area === 'power_endurance')?.label, 'Power endurance')
})

test('unrated areas (v1.97): all six stay in the list, last, in the standard order; the shared scale reads rated areas only', async () => {
  const { AREA_LABEL, TEST_AREAS } = await import('./profile.ts')
  const keys = TEST_AREAS.map((t) => t.area)
  const rated = [{ area: 'general', grade: 'V6', max_grade: 'V13+' }, { area: 'max', grade: 'V3', max_grade: 'V13+' }]
  assert.deepEqual(areaOrder(keys, rated), ['max', 'general', 'power', 'power_endurance', 'tension', 'board', 'foot'])
  assert.equal(sharedMax(rated, null), 13) // unrated areas never shorten the scale
  assert.deepEqual(keys.map((k) => AREA_LABEL[k]), ['Fingers', 'Pulling', 'Power', 'Power endurance', 'Tension', 'Board climbing', 'Foot control'])
})

test('frozen section order (Edit strength data): fixed for the visit, new order on a new visit', async () => {
  const { stepOrder } = await import('./gradeBars.ts')
  const keys = ['max', 'general', 'power'] as const
  const at = (a: string, b: string, c: string) => [{ area: 'max', grade: a }, { area: 'general', grade: b }, { area: 'power', grade: c }]
  // Mount with a cached estimate: sorted lowest first, then frozen while the scores change.
  let st = stepOrder(null, 'strength', keys, at('V5', 'V3', 'V4'))
  assert.deepEqual(st.order, ['general', 'power', 'max'])
  const same = stepOrder(st, 'strength', keys, at('V2', 'V9', 'V6')) // a live score refresh / a save changes the grades
  assert.equal(same, st)
  assert.deepEqual(same.order, ['general', 'power', 'max'])
  // A new visit (page mounted again / the section changed) takes the fresh order.
  st = stepOrder(st, 'about', keys, at('V2', 'V9', 'V6'))
  st = stepOrder(st, 'strength', keys, at('V2', 'V9', 'V6'))
  assert.deepEqual(st.order, ['max', 'power', 'general'])
})

test('frozen section order: no cached estimate -> the first score applies once if nothing was touched, else the standard order stays', async () => {
  const { stepOrder } = await import('./gradeBars.ts')
  const keys = ['max', 'general', 'power'] as const
  const first = [{ area: 'max', grade: 'V6' }, { area: 'general', grade: 'V3' }]
  let st = stepOrder(null, 'strength', keys, null)
  assert.equal(st.order, null) // waiting: the page shows the standard order meanwhile
  const untouched = stepOrder(st, 'strength', keys, first)
  assert.deepEqual(untouched.order, ['general', 'max', 'power'])
  assert.equal(stepOrder(untouched, 'strength', keys, [{ area: 'max', grade: 'V1' }]), untouched) // never again
  // The user focused a field before the first score: the initial (standard) order is kept.
  st = { ...st, touched: true }
  const kept = stepOrder(st, 'strength', keys, first)
  assert.deepEqual(kept.order, ['max', 'general', 'power'])
})
