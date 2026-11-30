/// <reference types="node" />
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'

// A modal <dialog> sits in the top layer, but it still inherits CSS (pointer-events: none) and inert from its DOM
// parents. The video's control row is pointer-events: none, so a dialog rendered there could not be tapped (the
// "Delete this video?" bug). Every modal dialog must be rendered on <body> through createPortal.
const SRC = join(import.meta.dirname, '..')

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((d) =>
    d.isDirectory() ? files(join(dir, d.name)) : d.name.endsWith('.tsx') ? [join(dir, d.name)] : [],
  )
}

test('every <dialog> is rendered through createPortal(…, document.body)', () => {
  const found: string[] = []
  for (const f of files(SRC)) {
    const src = readFileSync(f, 'utf8')
    for (const m of src.matchAll(/<dialog\s/g)) {
      found.push(f)
      const before = src.slice(Math.max(0, m.index - 40), m.index)
      assert.match(before, /createPortal\(\s*$/, `${f}: <dialog> must be the first argument of createPortal`)
    }
  }
  assert.ok(found.length >= 4, 'expected the app dialogs to be found')
})
