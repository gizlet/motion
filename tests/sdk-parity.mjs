import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import test from 'node:test'
import {Library, sample} from '@gizlet/motion'

const library = Library.builtin()
const trace = execFileSync('cargo', ['run', '--locked', '--quiet', '--example', 'sdk_trace'], {
  cwd: new URL('../', import.meta.url),
  encoding: 'utf8',
}).trim().split('\n').map(row => JSON.parse(row))
const samples = trace.filter(row => typeof row[0] === 'string')
const transitions = trace.slice(samples.length)

function close(actual, expected, context) {
  assert.ok(Math.abs(actual - expected) < 1e-8, context + ': ' + actual + ' vs ' + expected)
}

function compare(actual, expected, label) {
  assert.equal(actual.length, 21)
  assert.equal(expected.length, 21)
  for (let i = 0; i < 21; ++i) {
    for (let axis = 0; axis < 3; ++axis) close(actual[i][axis], expected[i][axis], label + ', joint ' + i)
  }
}

test('JS and Rust agree on all 31 motions across holds, wraps, pins and reverse time', () => {
  const ids = [...library.clips()].map(([prefix, clip]) => prefix + '/' + clip.id)
  assert.equal(ids.length, 31)
  assert.deepEqual([...new Set(samples.map(row => row[0]))], ids)
  assert.equal(samples.length, ids.length * 8)
  for (const [key, time, expected] of samples) {
    compare(sample(library.clip(key), time), expected, key + ' at ' + time)
  }
})

test('JS and Rust agree across interrupted blends, one-shot return, travel and time', () => {
  const actor = library.actor('base/walk')
  let i = 0
  function step(dt) {
    const [time, distance, busy, expected] = transitions[i++]
    compare(actor.tick(dt), expected, 'step ' + i)
    close(actor.time, time, 'time')
    close(actor.distance, distance, 'distance')
    assert.equal(actor.isOneShot(), busy)
  }
  step(0.11)
  actor.setBase('base/run', 0.15)
  step(0.06)
  actor.playOnce('fight/jab', 0.07)
  step(0.03)
  actor.playOnce('fight/kick', 0.065)
  step(0.04)
  actor.setBase('base/walk', 0.1)
  step(0.53)
  step(0.1)
  step(-0.09)
  actor.play('base/P074', 0.2)
  step(0.11)
  step(3)
  assert.equal(i, transitions.length)
})
