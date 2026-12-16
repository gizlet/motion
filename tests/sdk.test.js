import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {Library, sample, Player, rig} from '@gizlet/motion'

const read = name => JSON.parse(fs.readFileSync(new URL('../data/' + name + '.json', import.meta.url)))
const lib = Library.builtin()

test('the JavaScript package ships the same clip data as the Rust SDK', () => {
  const entries = [...lib.clips()]
  assert.equal(entries.length, 31)
  assert.deepEqual(lib.pack('base'), read('motions'))
  assert.deepEqual(lib.pack('fight'), read('fight'))
  assert.equal(lib.pack('missing'), undefined)
  assert.notEqual(lib.clip('base/idle'), lib.clip('fight/idle'))
  assert.throws(() => lib.clip('run'))
  for (const [prefix, clip] of entries) {
    const id = prefix + '/' + clip.id
    const pose = lib.actor(id).sample()
    assert.deepEqual(pose, sample(clip, 0))
    assert.equal(pose.length, rig.names.length)
    assert.ok(pose.flat().every(Number.isFinite))
  }
  assert.deepEqual(new Player(lib.pack('base'), 'run').tick(0.15), lib.actor('base/run').tick(0.15))
})

test('a one-shot returns to the latest base without losing excess time', () => {
  const a = lib.actor('base/idle'), b = lib.actor('base/idle')
  const rest = b.sample()
  a.playOnce('fight/jab', 0.05)
  a.tick(0.1)
  a.setBase('base/run', 0.08)
  assert.equal(a.key, 'fight/jab')
  a.tick(0.25)
  assert.equal(a.key, 'base/run')
  assert.ok(Math.abs(a.time - 0.04) < 1e-10)
  assert.equal(a.isOneShot(), false)
  a.setBase('base/run', 0.08)
  a.tick(0.12)
  assert.ok(Math.abs(a.time - 0.16) < 1e-10)
  assert.deepEqual(b.sample(), rest)
})

test('invalid requests preserve playback and a direct play holds a static pose', () => {
  const actor = lib.actor('fight/idle')
  actor.playOnce('fight/kick', 0.06)
  const before = actor.tick(0.12)
  assert.throws(() => actor.playOnce('base/run'))
  assert.throws(() => actor.play('fight/missing'))
  assert.throws(() => actor.setBase('base/missing'))
  assert.deepEqual(actor.tick(NaN), before)
  assert.equal(actor.isOneShot(), true)
  actor.play('base/P075')
  assert.equal(actor.isOneShot(), false)
  assert.deepEqual(actor.tick(9), actor.sample())
  assert.deepEqual(actor.sample(), sample(lib.clip('base/P075'), 0))
})

test('user packs preserve nested IDs, validate lengths and isolate mutable editor state', () => {
  const pack = read('motions')
  pack.clips[0].id = 'fight/kick'
  const custom = new Library().addPack('game', pack)
  const actor = custom.actor('game/fight/kick')
  const before = actor.sample()
  pack.clips[0].frames[0].root[0] = 2
  assert.deepEqual(actor.sample(), before)
  assert.throws(() => custom.addPack('game', pack))
  assert.throws(() => custom.addPack('bad/name', pack))
  pack.rig.lengths[7] += 0.01
  assert.throws(() => custom.addPack('other', pack))
  assert.equal(custom.pack('other'), undefined)
  assert.throws(() => custom.addPack('bad', {version: 2}))
  assert.equal(custom.pack('bad'), undefined)
})

test('the optional canvas renderer can be imported without a DOM', async () => {
  const {drawSquare, projected} = await import('@gizlet/motion/ink')
  const pose = lib.actor('base/run').tick(0.3)
  assert.equal(typeof drawSquare, 'function')
  assert.equal(projected(pose, -67, 0).length, 21)
})
