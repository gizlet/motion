import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { sample } from '../src/motion.js'
import { drawStick, skins } from '../src/skins.js'

// Record the geometry sent to Canvas, including the neon renderer's Path2D.
// A side view can project two different 3D joints onto the same point.
function finite(...values) {
  if (!values.every(Number.isFinite)) throw new Error('Invalid projected coordinate')
}

class Path {
  lineTo = finite
  closePath() {}
  arc(x, y, radius, ...angles) {
    finite(x, y, radius, ...angles)
    assert(radius >= 0)
  }
}

class CanvasProbe extends Path {
  beginPath() {}
  moveTo = finite
  translate = finite
  rotate = finite
  scale = finite
  quadraticCurveTo = finite
  fillRect = finite
  ellipse(x, y, rx, ry, angle, start, end) {
    finite(x, y, rx, ry, angle, start, end)
    assert(rx >= 0 && ry >= 0)
  }
  createLinearGradient(...values) { finite(...values); return { addColorStop() {} } }
  createRadialGradient(...values) { return this.createLinearGradient(...values) }
  depth = 0
  marks = 0
  globalAlpha = 1
  save() { this.depth++ }
  restore() { assert(this.depth-- > 0) }
  fill() { this.marks++ }
  stroke() { this.marks++ }
}

test('stick styles handle front, oblique and side views without changing the pose', t => {
  const previous = globalThis.Path2D
  globalThis.Path2D = Path
  t.after(() => {
    if (previous === undefined) delete globalThis.Path2D
    else globalThis.Path2D = previous
  })
  const html = fs.readFileSync('docs/index.html', 'utf8')
  const {pack} = JSON.parse(html.match(/<script type="application\/json" id="data">(.+?)<\/script>/s)[1])
  for (const clip of pack.clips) {
    const pose = sample(clip, clip.duration * .48, pack.rig)
    for (const [left, front] of [[0,1], [.8,.6], [1,0], [-1,0]]) {
      const projected = Object.freeze(pose.map(([x,y,z]) =>
        Object.freeze([200 * (front*x + left*z), -200*y, left*x - front*z])))
      for (const [key] of skins) {
        if (key === 'robot') continue
        const ctx = new CanvasProbe()
        drawStick(ctx, key, projected, 200, 3, clip.speed || 0, [left,front], [0,0])
        assert.equal(ctx.depth, 0)
        assert(ctx.marks > 0)
      }
    }
  }
})
