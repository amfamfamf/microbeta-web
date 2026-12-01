/**
 * Organize drag-to-reorder: the order of the clips array is the order within each route (and so the order sent to
 * POST /groups, i.e. group_index). Pure helpers, so node tests cover them.
 */

export interface Placed {
  key: string
  group: string
}

/** The keys of one route, in order. */
export const keysOf = <T extends Placed>(list: T[], group: string): string[] =>
  list.filter((c) => c.group === group).map((c) => c.key)

/**
 * Move `key` into route `to` at position `index` (0-based among that route's other clips; past the end = last).
 * Returns a new array; other clips keep their order.
 */
export function moveTo<T extends Placed>(list: T[], key: string, to: string, index: number): T[] {
  const item = list.find((c) => c.key === key)
  if (!item) return list
  const rest = list.filter((c) => c.key !== key)
  const moved = item.group === to ? item : ({ ...item, group: to } as T)
  const inGroup = rest.filter((c) => c.group === to)
  if (!inGroup.length) return [...rest, moved]
  const i = Math.max(0, Math.min(index, inGroup.length))
  if (i === inGroup.length) {
    const at = rest.indexOf(inGroup[inGroup.length - 1]) + 1
    return [...rest.slice(0, at), moved, ...rest.slice(at)]
  }
  const at = rest.indexOf(inGroup[i])
  return [...rest.slice(0, at), moved, ...rest.slice(at)]
}

/** Where a keyboard arrow takes the clip: one place up/down, crossing into the route above/below at its edge. */
export type Step = { group: string; index: number } | { group: 'new'; index: 0 } | null

/**
 * `order`: the routes as shown, in order. Up from a route's first place → the end of the route above. Down from a
 * route's last place → the start of the route below; from the last route's last place → a new route (only if the clip
 * is not alone in its route). null = it cannot move further.
 */
export function stepTarget<T extends Placed>(list: T[], order: string[], key: string, dir: -1 | 1): Step {
  const item = list.find((c) => c.key === key)
  if (!item) return null
  const keys = keysOf(list, item.group)
  const i = keys.indexOf(key)
  const gi = order.indexOf(item.group)
  if (dir === -1) {
    if (i > 0) return { group: item.group, index: i - 1 }
    if (gi > 0) {
      const prev = order[gi - 1]
      return { group: prev, index: keysOf(list, prev).length }
    }
    return null
  }
  if (i < keys.length - 1) return { group: item.group, index: i + 1 }
  if (gi >= 0 && gi < order.length - 1) return { group: order[gi + 1], index: 0 }
  return keys.length > 1 ? { group: 'new', index: 0 } : null
}
