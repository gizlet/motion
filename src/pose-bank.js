// Fit local, uncalibrated 2D views without loading a model or image. Pixel
// positions are transient. A clip stores only directions on the shared rig.
import { add, clamp, cross, dot, length, mix, mul, rig, solve, sub, unit } from './motion.js'
import { cameras, ground, standing } from './catalog.js'

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1]
const fallback = standing().dirs
const series = { figure: '全身造型', single: '单人动作', upper: '半身', pair: '双人' }
const joints = [5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19]
const midpoint = (a, b) => a && b ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.min(a[2], b[2])] : null

function read(person) {
  if (!Array.isArray(person) || ![17, 21].includes(person.length)) return null
  const coco = person.length === 17
  const k = person.map(p => {
    if (!p || !Number.isFinite(p[0]) || !Number.isFinite(p[1])) return null
    const w = coco ? clamp((p[2] - .08) / .57, 0, 1) : 1
    return w > 0 ? [p[0], -p[1], w] : null
  })
  const points = coco ? [
    midpoint(k[11], k[12]), null, midpoint(k[5], k[6]), null,
    midpoint(k[3], k[4]) ?? midpoint(k[1], k[2]) ?? k[0],
    k[5], k[7], k[9], null, k[6], k[8], k[10], null,
    k[11], k[13], k[15], null, k[12], k[14], k[16], null
  ] : k
  points[0] ??= midpoint(points[13], points[17])
  points[2] ??= midpoint(points[5], points[9])
  // Estimate image scale from a high quantile of projected bone lengths.
  // A single long false detection or a foreshortened limb cannot set it.
  const spans = []
  for (const i of [...joints, 2, 4]) {
    const a = points[i === 2 ? 0 : i === 4 ? 2 : rig.parents[i]], b = points[i]
    if (!a || !b) continue
    const d = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (d > 1) spans.push(d / (i === 2 ? .44 : i === 4 ? .247 : rig.lengths[i]))
  }
  if (spans.length < 2) return null
  spans.sort((a, b) => a - b)
  const scale = spans[Math.floor((spans.length - 1) * .8)]
  return { points, scale, coco }
}

// COCO records can change order across viewpoints. Compare the shape and
// relative height of each subject, testing both lateral label assignments.
function compare(ref, view, camera, limb, flip) {
  let sum = 0, mass = 0
  const ids = limb ? [limb, limb + 1, limb + 2, limb + 4, limb + 5, limb + 6] : [0, 2, 4]
  for (const i of ids) {
    const anchor = limb ? (limb === 5 ? 2 : 0) : 0
    const j = !flip ? i : i < limb + 4 ? i + 4 : i - 4
    const a = ref.points[i], b = view.points[j]
    if (!a || !b) continue
    const ca = ref.points[anchor], cb = view.points[anchor]
    if (limb && !(ca && cb)) continue
    const dx = limb ? (a[0] - ca[0]) / ref.scale - (b[0] - cb[0]) / view.scale : (a[0] - b[0]) / 900
    const dy = limb ? (a[1] - ca[1]) / ref.scale - (b[1] - cb[1]) / view.scale : (a[1] - b[1]) / 1200
    const w = Math.min(a[2], b[2])
    sum += w * (Math.abs(dx) * (camera === 'side' ? .14 : .9) + Math.abs(dy) * (camera === 'high' || camera === 'low' ? .55 : 1))
    mass += w
  }
  return mass ? sum / mass : .35
}

function assign(refs, candidates, camera) {
  const cost = (a, b) => {
    if (!a || !b) return 1.5
    const limb = i => Math.min(compare(a, b, camera, i, false), compare(a, b, camera, i, true))
    return 2 * compare(a, b, camera, 0, false) + limb(5) + limb(13)
  }
  const ordered = candidates.slice()
  if (refs.length === 2) {
    const [a, b] = refs, [x, y] = ordered
    if (cost(a, y) + cost(b, x) + .055 < cost(a, x) + cost(b, y)) {
      ordered[0] = y
      ordered[1] = x
    }
  }
  return ordered.map((v, i) => {
    if (!v || !refs[i] || !v.coco) return v
    const points = v.points.slice()
    for (const j of [5, 13]) {
      if (compare(refs[i], v, camera, j, false) < compare(refs[i], v, camera, j, true) + .07) continue
      for (let k = j; k < j + 4; k++) [points[k], points[k + 4]] = [points[k + 4], points[k]]
    }
    return { ...v, points }
  })
}

// Each observation describes the projection of a unit-length bone. Width
// measurements across both hips/shoulders survive a missing centre marker.
function projected(view, i) {
  const { points: p, scale } = view
  let a = p[rig.parents[i]], b = p[i], len = rig.lengths[i]
  if (i === 5 || i === 13) {
    a = p[i + 4]
    len *= 2
  }
  if (i === 2 && !a) { a = p[0]; len = .44 }
  if (i === 4 && !a) { a = p[2]; len = .247 }
  if (!a || !b) return null
  const x = (b[0] - a[0]) / (scale * len), y = (b[1] - a[1]) / (scale * len)
  const size = Math.hypot(x, y)
  if (size < .015 || size > 2.1) return null
  let weight = Math.min(a[2], b[2]) ** 1.5
  if (size > 1.25) weight *= (.22 / (size - 1.03)) ** 2
  return { x: x / Math.max(1, size), y: y / Math.max(1, size), weight }
}

function projection(yaw, pitch) {
  const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180
  return [[Math.cos(a), 0, Math.sin(a)],
    [Math.sin(a) * Math.sin(b), Math.cos(b), -Math.cos(a) * Math.sin(b)]]
}

// The camera names specify a class of view, not a calibrated angle. Estimate
// the side and oblique azimuth independently, including which side was used.
// Opposed pitched views give an initial depth estimate before the yaw fit.
function calibrate(views) {
  const seeds = []
  for (const i of [2, 4, 5, 6, 7, 10, 11, 13, 14, 15, 18, 19]) {
    const front = views.front?.bones[i]
    if (!front) continue
    let z = 0, w = 0
    for (const [name, sign] of [['high', -1], ['low', 1]]) {
      const b = views[name]?.bones[i]
      if (b) {
        z += sign * b.weight * (b.y - .84 * front.y) / .54
        w += b.weight
      }
    }
    seeds[i] = [front.x, front.y, clamp(z / Math.max(.33, w), -1, 1)]
  }
  for (const [name, view] of Object.entries(views)) {
    const side = name === 'side', diag = name === 'diag'
    let yaw = 0
    if (side || diag) {
      let best = Infinity
      for (const angle of side ? [80, 62, 43, 95, -80, -62, -43, -95] : [33, 18, 6, 47, -33, -18, -6, -47]) {
        const [axis] = projection(angle, 0)
        let error = .001 * Math.abs(Math.abs(angle) - (side ? 80 : 33))
        for (const i of joints) {
          const b = view.bones[i]
          if (seeds[i] && b) {
            const delta = dot(axis, seeds[i]) - b.x
            error += Math.min(.32, delta * delta) * b.weight * views.front.bones[i].weight
          }
        }
        if (error < best) { best = error; yaw = angle }
      }
    }
    const [right, up] = projection(yaw, name === 'high' ? 34 : name === 'low' ? -32 : 0)
    view.right = right
    view.up = up
    view.weight = name === 'front' ? 4.2 : diag ? 1.4 : side ? 1 : .78
  }
}

// Iteratively reproject a 3D unit direction. Bound the influence of a
// disagreeing camera, and prioritise direction over apparent length.
function recover(views, i, prior) {
  const rows = []
  let seed = [0, 0, 0]
  for (const v of views) {
    const b = v.bones[i]
    if (!b) continue
    const w = v.weight * b.weight
    const vec = add(mul(v.right, b.x), mul(v.up, b.y))
    seed = add(seed, mul(vec, w))
    rows.push({ x: b.x, y: b.y, right: v.right, up: v.up, w })
  }
  if (!rows.length) return prior.slice()
  let result = unit(seed, prior)
  for (let k = 0; k < 10; k++) {
    let delta = [0, 0, 0], total = .05
    for (const { x, y, right, up, w } of rows) {
      const dx = x - dot(result, right), dy = y - dot(result, up)
      const cutoff = k < 3 ? .82 : .35
      const weight = w * Math.min(1, cutoff / Math.max(.001, Math.hypot(dx, dy)))
      delta = add(delta, add(mul(right, weight * dx), mul(up, weight * dy)))
      total += weight
    }
    result = unit(add(result, mul(delta, 1.24 / total)), prior)
  }
  return result
}

function infer(person, upper) {
  const views = {}
  for (const [name, v] of Object.entries(person)) {
    if (!v) continue
    views[name] = { bones: rig.names.map((_, i) => i ? projected(v, i) : null) }
  }
  calibrate(views)
  const camera = Object.values(views)
  const found = i => camera.some(v => v.bones[i])
  const bone = (i, prior = fallback[i - 1]) => recover(camera, i, prior)
  const lower = found(1) ? bone(1) : bone(2, Y)
  const upperBack = bone(2, lower)
  const neck = bone(3, unit(mix(upperBack, bone(4, Y), .4)))
  const head = bone(4, neck)
  const projectAcross = (across, up) => {
    const fallback = Math.abs(up[0]) > .9 ? Z : X
    const project = d => sub(d, mul(up, dot(d, up)))
    return unit(project(across), unit(project(fallback)))
  }
  const shoulders = projectAcross(bone(5), upperBack)
  let hips = upper ? unit([shoulders[0], 0, shoulders[2]], X) : projectAcross(bone(13, shoulders), lower)
  // A detector may label the lower body backwards on a turned subject.
  // Exchange complete chains so each leg stays attached to the correct hip.
  const swapLegs = person.front?.coco && dot(hips, shoulders) < -.25 && Math.abs(hips[0]) > .35
  if (swapLegs) hips = mul(hips, -1)
  const facing = unit(cross(hips, lower), Z)
  const forward = unit([facing[0], 0, facing[2]], Z)
  const dirs = [lower, upperBack, neck, head]
  for (const [start, sign] of [[5, 1], [9, -1]]) {
    const arm = bone(start + 1, unit(add(mul(upperBack, -.88), mul(shoulders, .3 * sign))))
    const forearm = bone(start + 2, unit(add(arm, mul(facing, .44))))
    dirs.push(mul(shoulders, sign), arm, forearm, bone(start + 3, forearm))
  }
  const standingKnees = []
  for (const [index, sign] of [[13, 1], [17, -1]]) {
    const start = swapLegs ? 30 - index : index
    const noLeg = upper || !(found(start + 1) || found(start + 2))
    const stance = (z, spread) => unit(add([0, -1, 0], add(mul(hips, sign * spread), mul(forward, z))))
    let thigh = noLeg ? stance(.13, .12) : bone(start + 1, stance(.13, .12))
    let shin = noLeg ? stance(-.13, .05) : bone(start + 2, stance(-.13, .05))
    // For a planted leg, the knee normally bends towards the body's
    // facing direction. A wrong camera handedness can invert the depth of
    // both links. Reflect the depth only if it improves the bend and leaves
    // the image-plane coordinates intact. Do not constrain lifted limbs.
    if (person.front?.coco && !noLeg && lower[1] > .46 && thigh[1] < -.3 && shin[1] < -.3) {
      const bend = dot(sub(thigh, shin), forward)
      const reflected = bend - 2 * (thigh[2] - shin[2]) * forward[2]
      const flip = bend < -.12 && reflected > .04
      if (flip) {
        thigh = [thigh[0], thigh[1], -thigh[2]]
        shin = [shin[0], shin[1], -shin[2]]
      }
      standingKnees.push(flip)
    }
    const toe = unit(add(mul(forward, .96), add([0, -.28, 0], mul(hips, sign * .09))))
    const extended = shin[1] > -.34 && (dot(shin, forward) < -.3 || dot(thigh, shin) > .68)
    dirs.push(mul(hips, sign), thigh, shin, bone(start + 3, extended ? shin : toe))
  }
  if (standingKnees.length === 2 && standingKnees.every(Boolean)) {
    // Both chains implicated the same left/right camera ambiguity.
    for (let i = 0; i < 12; i++) dirs[i] = [dirs[i][0], dirs[i][1], -dirs[i][2]]
    hips = dirs[12] = [hips[0], hips[1], -hips[2]]
    dirs[16] = mul(hips, -1)
    for (const i of [15, 19]) dirs[i] = [-dirs[i][0], dirs[i][1], dirs[i][2]]
  }
  const frame = { root: [0, 0, 0], dirs, time: 0 }
  const p = solve(frame)
  const diff = p[15][1] - p[19][1]
  if (Math.abs(diff) < .09 && p[15][1] < -.57 && p[19][1] < -.57) {
    const dy = clamp(hips[1] - diff / (2 * rig.lengths[13]), -.6, .6)
    const across = mul(unit([hips[0], 0, hips[2]], X), Math.sqrt(1 - dy * dy))
    dirs[12] = add(across, [0, dy, 0])
    dirs[16] = mul(dirs[12], -1)
  }
  return ground(frame)
}

export function poseBank(items, manual = {}, pairs = []) {
  const groups = new Map()
  const corrections = pairs?.items ?? pairs
  const source = Array.isArray(corrections) ? items : { ...items, ...corrections }
  for (const [key, people] of Object.entries(source ?? {})) {
    const match = /^(.+)_P(\d{1,6})_(front|diag|side|high|low)$/i.exec(key)
    if (!match || !Array.isArray(people)) continue
    const [, code, number, name] = match
    const id = 'P' + number.padStart(3, '0')
    const kind = code.startsWith('pair') ? 'pair' : code.startsWith('upper') ? 'upper'
      : code.endsWith('single') ? 'single' : 'figure'
    const base = kind + '/' + id
    if (!groups.has(base)) groups.set(base, { kind, id, shots: {} })
    const group = groups.get(base)
    const edit = manual?.[key]
    const records = people.length === 17 || people.length === 21 ? [people] : people.slice(0, 2)
    if (edit?.points) {
      records[0] = edit.points
      group.edit = edit
    }
    group.shots[name.toLowerCase()] = records.map(read)
  }
  const clips = []
  for (const [key, { id, kind, shots, edit }] of [...groups].sort(([a], [b]) => a.localeCompare(b))) {
    const ranked = cameras.map(k => shots[k]).filter(s => s?.some(Boolean))
    const ref = ranked.find(s => s.length === 2 && s.every(Boolean)) ?? ranked[0]
    if (!ref) continue
    const views = {}
    for (const name of cameras) {
      if (!shots[name]) continue
      views[name] = shots[name] === ref ? ref : assign(ref, shots[name], name)
    }
    const paired = kind === 'pair'
    for (let j = 0; j < (paired ? 2 : 1); j++) {
      const actor = Object.fromEntries(Object.entries(views).map(([k, v]) => [k, v[j]]))
      if (!Object.values(actor).some(Boolean)) continue
      const suffix = paired ? (j ? 'B' : 'A') : ''
      const name = edit?.name || series[kind] + ' ' + id.slice(1) + (paired ? '·' + suffix : '')
      const clipId = edit && kind === 'figure' ? id : 'atlas/' + key + (paired ? '-' + suffix : '')
      clips.push({ id: clipId, name, loop: false, duration: 1, frames: [infer(actor, kind === 'upper')] })
    }
  }
  return clips
}
