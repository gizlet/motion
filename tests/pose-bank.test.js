import test from 'node:test'
import assert from 'node:assert/strict'
import { dot, length, rig, solve, sub, unit, validate } from '../src/motion.js'
import { standing } from '../src/catalog.js'
import { poseBank } from '../src/pose-bank.js'

// Only synthetic projections of the public skeleton are used in these tests.
function model(raised = true) {
  const f = standing()
  f.dirs[5] = unit([.75, raised ? .58 : -.6, .42])
  f.dirs[6] = unit([-.26, raised ? .62 : -.84, .76])
  f.dirs[7] = f.dirs[6]
  return solve(f)
}
function view(p, yaw = 0, tilt = 0, x = 450) {
  const s = Math.sin(yaw), c = Math.cos(yaw)
  return p.map(([a, b, z]) => [
    x + 430 * (c * a + s * z),
    1000 - 430 * (b * Math.cos(tilt) + Math.sin(tilt) * (s * a - c * z))
  ])
}
function coco(points) {
  return [4, 4, 4, 4, 4, 5, 9, 6, 10, 7, 11, 13, 17, 14, 18, 15, 19]
    .map(i => points[i] ? [...points[i], .89] : [0, 0, 0])
}
function check(clips) {
  validate({ version: 1, rig, clips })
  for (const clip of clips) {
    assert.equal(clip.frames.length, 1)
    const p = solve(clip.frames[0])
    assert(Math.min(...p.map(q => q[1])) >= 0)
    for (let i = 1; i < p.length; i++) {
      assert(Math.abs(length(sub(p[i], p[rig.parents[i]])) - rig.lengths[i]) < 1e-7)
    }
  }
}

test('five views recover a lifted elbow and forward wrist with a weak outlier', () => {
  const p = model()
  const bad = coco(view(p, .54))
  bad[9] = [22, 1150, .11]
  const clips = poseBank({
    action_P123_front: [view(p)],
    action_P123_diag: [bad],
    action_P123_side: [view(p, Math.PI / 2)],
    action_P123_high: [view(p, 0, .59)],
    action_P123_low: [view(p, 0, -.56)]
  })
  check(clips)
  assert.equal(clips[0].id, 'atlas/figure/P123')
  const dirs = clips[0].frames[0].dirs
  for (const i of [6, 7]) assert(dot(dirs[i - 1], unit(sub(p[i], p[i - 1]))) > .96)
  assert(dirs[6][2] > .55)
})

test('a corrected main view retains its short ID and input points', () => {
  const items = { action_P132_front: [coco(view(model(false)))] }
  const manual = { action_P132_front: { name: 'Lift', points: view(model()) } }
  const saved = JSON.stringify({ items, manual })
  const clips = poseBank(items, manual)
  check(clips)
  assert.equal(clips[0].id, 'P132')
  assert.equal(clips[0].name, 'Lift')
  assert(clips[0].frames[0].dirs[5][1] > 0)
  assert.equal(JSON.stringify({ items, manual }), saved)
})

test('partial upper views gain a grounded stance without borrowing clipped ankles', () => {
  const pts = view(model()).map((pt, i) => i >= 13 ? null : pt)
  const clips = poseBank({ upper_P110_front: [coco(pts)], single_P110_front: [view(model())] })
  check(clips)
  assert.equal(clips.length, 2)
  const pose = solve(clips.find(c => c.id === 'atlas/upper/P110').frames[0])
  assert(pose[0][1] > .8)
  assert(Math.abs(pose[15][1] - pose[19][1]) < 1e-6)
  assert(pose[15][0] > pose[19][0])
})

test('partners stay distinct when the second view reverses the order', () => {
  const a = model(), b = model(false)
  const items = { pair_P114_front: [coco(view(a, 0, 0, 290)), coco(view(b, 0, 0, 600))],
    pair_P114_side: [coco(view(b, 1.4)), coco(view(a, 1.4))] }
  const clips = poseBank(items)
  check(clips)
  assert.deepEqual(clips.map(c => c.id), ['atlas/pair/P114-A', 'atlas/pair/P114-B'])
  assert(clips[0].frames[0].dirs[5][1] > .2)
  assert(clips[1].frames[0].dirs[5][1] < -.2)
  assert.deepEqual(poseBank({ pair_P114_front: [items.pair_P114_front[0]] }, {}, { items }), clips)
  assert.deepEqual(poseBank({}), [])
})
