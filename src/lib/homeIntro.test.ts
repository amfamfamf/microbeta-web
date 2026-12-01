/// <reference types="node" />
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { FALL_FROM, FALL_TO, INTRO_CLIMB_MS, INTRO_FALL_MS, INTRO_KEY, takeIntro } from './homeIntro.ts'

const mem = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

test('takeIntro: once per session, then never again in it', () => {
  const s = mem()
  assert.equal(takeIntro(s, false, false), true)
  assert.equal(s.m.get(INTRO_KEY), '1')
  assert.equal(takeIntro(s, false, false), false)
})

test('takeIntro: never with reduced motion, a ?clip= deep link, or no storage', () => {
  assert.equal(takeIntro(mem(), true, false), false)
  assert.equal(takeIntro(mem(), false, true), false)
  assert.equal(takeIntro(null, false, false), false)
  const throwing = { getItem: () => { throw new Error('blocked') }, setItem: () => {} }
  assert.equal(takeIntro(throwing, false, false), false)
})

test('timeline: about 2 s of climbing and 1 s of falling', () => {
  assert.ok(INTRO_CLIMB_MS >= 1800 && INTRO_CLIMB_MS <= 2200)
  assert.ok(INTRO_FALL_MS >= 900 && INTRO_FALL_MS <= 1200)
  assert.equal(Math.round((FALL_TO - FALL_FROM) * 1000), INTRO_FALL_MS)
})
