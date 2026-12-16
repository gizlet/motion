import {
  BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Group, Matrix4, Quaternion, Shape,
  SphereGeometry, TorusGeometry, Vector3
} from 'three'
import { sample, validate } from './motion.js'
import { poseRig } from './proportions.js'
import { isCharacter, Runner } from './avatar.js'

// The same binary layout is used by Studio and by the command-line exporter.
export function encodeGlb(pack,finish=0) {
  const {rig:source,clips}=validate(pack)
  const rig=poseRig(source,finish)
  const { names, parents, lengths } = rig
  const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
  const difference = (a, b) => a.clone().sub(b)
  const rotate = (from, to) => new Quaternion().setFromUnitVectors(from, to)
  const points = p => p.map(q => new Vector3(...q))
  const links = [5, 6, 7, 9, 10, 11, 13, 14, 15, 17, 18, 19]
  const branches = [5, 9, 13, 17]
  const ends = [4, 8, 12, 16, 20]
  const flip = q => q.set(-q.x, -q.y, -q.z, -q.w)

  // T-pose. Local Y is the outgoing bone axis on each limb.
  const rest = [new Vector3(0, lengths[14] + lengths[15] + .069, 0)]
  for (let i = 1; i < names.length; i++) {
    let dir = Y
    if (i >= 5 && i <= 8 || i === 13) dir = X
    if (i >= 9 && i <= 12 || i === 17) dir = X.clone().negate()
    if ([14, 15, 18, 19].includes(i)) dir = Y.clone().negate()
    if (i === 16 || i === 20) dir = new Vector3(0, -.28, .96)
    rest.push(rest[parents[i]].clone().addScaledVector(dir, lengths[i]))
  }

  // Project an anatomical frame onto an orthonormal basis. For the pelvis and
  // chest, keep the transverse axis exact so both side joints stay on the bar.
  function basis(x, y, transverse) {
    x.normalize()
    y.normalize()
    const z = x.clone().cross(y)
    if (z.lengthSq() < 1e-12) {
      const fixed = transverse ? x : y
      z.copy(Math.abs(fixed.z) < .9 ? Z : X).projectOnPlane(fixed)
    }
    z.normalize()
    if (transverse) y.crossVectors(z, x)
    else x.crossVectors(y, z)
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)).normalize()
  }

  function orient(p, prev) {
    const axis = (a, b) => difference(p[b], p[a]).normalize()
    const q = []
    q[0] = basis(axis(17, 13), axis(0, 1), true)
    q[1] = basis(axis(9, 5), axis(1, 2), false)
    q[2] = basis(axis(9, 5), axis(2, 3), true)
    q[3] = basis(axis(9, 5), axis(3, 4), false)
    for (const i of links) {
      // Carry the previous frame along the bend to avoid an arbitrary roll flip.
      const last = prev?.[i] ?? new Quaternion().setFromAxisAngle(Z, i >= 13 ? Math.PI : i < 9 ? -Math.PI / 2 : Math.PI / 2)
      q[i] = rotate(Y.clone().applyQuaternion(last), axis(i, i + 1)).multiply(last).normalize()
    }
    for (const i of ends) q[i] = q[parents[i]]
    return q
  }
  function local(p, q) {
    return parents.map((j, i) => {
      const inv = j < 0 ? new Quaternion() : q[j].clone().invert()
      const t = j < 0 ? p[i] : difference(p[i], p[j]).applyQuaternion(inv)
      return { translation: t.toArray(), rotation: inv.multiply(q[i]).normalize().toArray() }
    })
  }
  const bind = orient(rest)
  const bindLocals = local(rest, bind)
  const nodes = names.map((name, i) => {
    const children = parents.flatMap((j, k) => j === i ? [k] : [])
    return { name, ...bindLocals[i], ...(children.length && { children }) }
  })
  const meshNode = nodes.push({ name: 'Figure', mesh: 0, skin: 0 }) - 1
  // raylib 6 reads the world transform above the first joint. Give it an identity parent.
  const rigRoot = nodes.push({ name: 'RigRoot', children: [0] }) - 1
  const doc = {
    asset: { version: '2.0', generator: 'Figure Motion' },
    scene: 0, scenes: [{ nodes: [rigRoot, meshNode] }], nodes,
    materials: [], meshes: [{ name: 'Figure', primitives: [] }],
    accessors: [], bufferViews: [], animations: []
  }

  // Build aligned little-endian accessors for a single embedded GLB buffer.
  const chunks = []
  let offset = 0
  function accessor(data, type, componentType = 5126, bounds = false, target) {
    const width = { SCALAR: 1, VEC3: 3, VEC4: 4, MAT4: 16 }[type]
    const bytes = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[componentType]
    const size = bytes * data.length
    const binary = new Uint8Array(Math.ceil(size / 4) * 4)
    const view = new DataView(binary.buffer)
    const bufferView = doc.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: size, target }) - 1
    const item = { bufferView, type, count: data.length / width, componentType }
    if (bounds) {
      item.min = Array(width).fill(Infinity)
      item.max = Array(width).fill(-Infinity)
    }
    for (let i = 0; i < data.length; i++) {
      const n = componentType === 5126 ? Math.fround(data[i]) : data[i]
      if (!Number.isFinite(n)) throw new Error('Non-finite value in accessor ' + doc.accessors.length)
      if (componentType === 5126) view.setFloat32(i * bytes, n, true)
      else if (bytes === 2) view.setUint16(i * bytes, n, true)
      else if (bytes === 4) view.setUint32(i * bytes, n, true)
      else view.setUint8(i, n)
      if (bounds) {
        const k = i % width
        item.min[k] = Math.min(item.min[k], n)
        item.max[k] = Math.max(item.max[k], n)
      }
    }
    chunks.push(binary)
    offset += binary.length
    return doc.accessors.push(item) - 1
  }
  const inverses = rest.flatMap((p, i) =>
    new Matrix4().compose(p, bind[i], new Vector3(1, 1, 1)).invert().toArray())
  doc.skins = [{ name: 'Motion rig', skeleton: 0, joints: names.map((_, i) => i),
    inverseBindMatrices: accessor(inverses, 'MAT4') }]

  const stickColors = {
    ink: [
      ['Ink', '#171b1c', 0, .96], ['Vermilion silk', '#e73725', .04, .58]
    ],
    chalk: [
      ['Chalk', '#fffdf7', 0, .71], ['Eyes', '#151c2e', 0, .54],
      ['Crown', '#ffbd33', .26, .38, [.16, .059, 0]]
    ],
    neon: [
      ['Aurora', '#ffffff', 0, .51, [.018, .055, .25]],
      ['Midnight', '#0c2346', .35, .32],
      ['Halo', '#47faff', .04, .21, [.12, .91, 1]]
    ]
  }
  const isStick = Object.hasOwn(stickColors, finish)
  const key = isCharacter(finish) ? finish : 'robot'
  const runner = isStick ? null : new Runner(new Group(), key)
  if (runner && key === 'robot') {
    // Numeric 3 remains the pearl fallback used by the bare skeleton.
    const index = finish === 1 || finish === 2 ? finish : 0
    runner.finish(finish === 'falcon' ? 3 : index)
  }
  doc.materials = isStick ? stickColors[finish].map(([name, hex, metallicFactor, roughnessFactor, emissiveFactor]) => ({
    name,
    pbrMetallicRoughness: {
      baseColorFactor: [...new Color(hex).toArray(), 1], metallicFactor, roughnessFactor
    },
    ...(emissiveFactor && { emissiveFactor })
  })) : Object.entries(runner.mat).map(([name, mat]) => {
    const material = {
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [...mat.color.toArray(), 1],
        metallicFactor: mat.metalness, roughnessFactor: mat.roughness
      }
    }
    // Preserve the viewport intensity while keeping core glTF factors in [0, 1].
    const emission = mat.emissive.toArray().map(c => c * mat.emissiveIntensity)
    const strength = Math.max(1, ...emission)
    if (emission.some(c => c > 0)) material.emissiveFactor = emission.map(c => c / strength)
    if (strength > 1) {
      doc.extensionsUsed = ['KHR_materials_emissive_strength']
      material.extensions = { KHR_materials_emissive_strength: { emissiveStrength: strength } }
    }
    return material
  })
  // Keep each primitive within raylib's 16-bit index range. Different
  // primitives can reuse a material when many parts share the same finish.
  const batchFor = material => ({ material, position: [], normal: [], joints: [], weights: [], indices: [] })
  const batches = doc.materials.map((_, i) => batchFor(i))
  const active = batches.slice()
  function part(geo, material, bone, skin) {
    const { position, normal, color } = geo.attributes
    const indices = geo.index?.array
    const limit = 65535
    const expanded = position.count > limit
    const count = expanded && indices ? indices.length : position.count
    for (let first = 0; first < count; first += limit) {
      const size = Math.min(limit, count - first)
      let batch = active[material]
      if (batch.position.length / 3 + size > limit) {
        batch = active[material] = batchFor(material)
        batches.push(batch)
      }
      const start = batch.position.length / 3
      if (indices && !expanded) {
        for (const i of indices) batch.indices.push(start + i)
      } else {
        for (let i = 0; i < size; i++) batch.indices.push(start + i)
      }
      if (color) batch.color ??= []
      // Expand only an oversized source mesh, in whole triangles. Ordinary
      // indexed pieces retain their shared vertices and original order.
      for (let k = first; k < first + size; k++) {
        const i = expanded && indices ? indices[k] : k
        batch.position.push(position.getX(i), position.getY(i), position.getZ(i))
        batch.normal.push(normal.getX(i), normal.getY(i), normal.getZ(i))
        if (color) batch.color.push(color.getX(i), color.getY(i), color.getZ(i))
        const [end, w] = skin?.(i) ?? [0, 0]
        batch.joints.push(bone, end, 0, 0)
        batch.weights.push(1 - w, w, 0, 0)
      }
    }
    geo.dispose()
  }
  function oval(i, mat, center, size, rotation = new Quaternion(), segments = 16) {
    const geo = new SphereGeometry(1, segments, Math.round(segments * .65))
    geo.scale(...size).applyQuaternion(rotation).translate(...center.toArray())
    part(geo, mat, i)
  }

  // Sweep rounded cross-sections along local Y. Individual profiles can move
  // their centres, vary the section shape, or rake a band towards the front.
  const signedPow = (x, p) => Math.sign(x) * Math.abs(x) ** p
  function loft(bone, mat, center, rows, opts = {}) {
    const { rot, n = 20, round = 1, size = 1, skin } = opts
    const pos = [], indices = [], tint = []
    for (const [row, [y, rx, rz, z = 0, rake = 0]] of rows.entries()) {
      const color = opts.tint?.(y).toArray()
      for (let j = 0; j < n; j++) {
        const a = 2 * Math.PI * j / n
        const u = signedPow(Math.sin(a), round), v = signedPow(Math.cos(a), round)
        const pt = new Vector3(u * rx, y + v * rake, v * rz + z).multiplyScalar(size)
        if (rot) pt.applyQuaternion(rot)
        pos.push(...pt.add(center).toArray())
        if (color) tint.push(...color)
        if (row) {
          const lo = (row - 1) * n, a = lo + j, b = lo + (j + 1) % n
          indices.push(a, b, b + n, a, b + n, a + n)
        }
      }
    }
    for (let j = 1; j < n - 1; j++) {
      const top = (rows.length - 1) * n
      indices.push(0, j + 1, j, top, top + j, top + j + 1)
    }
    const geo = new BufferGeometry()
    geo.setAttribute('position', new Float32BufferAttribute(pos, 3))
    if (tint.length) geo.setAttribute('color', new Float32BufferAttribute(tint, 3))
    geo.setIndex(indices)
    geo.computeVertexNormals()
    part(geo, mat, bone, skin && (i => skin(rows[Math.floor(i / n)][0])))
  }

  if (isStick) stickFigure({ finish, rest, parents, lengths, part, oval, loft, clips })
  const runnerPose = runner && bindRunner(runner, rest, bind, part)
  // The rigid waist and chest have distinct axes. The helmet can also
  // turn separately from the collar. All other tips inherit the parent.
  const translate = new Set([0, 1, 3, ...branches])
  const inherit = new Set(ends)
  if (runnerPose) {
    translate.add(2)
    inherit.delete(4)
  }

  for (const b of batches) {
    if (!b.indices.length) continue
    doc.meshes[0].primitives.push({
      material: b.material,
      attributes: {
        POSITION: accessor(b.position, 'VEC3', 5126, true, 34962),
        NORMAL: accessor(b.normal, 'VEC3', 5126, false, 34962),
        ...(b.color && { COLOR_0: accessor(b.color, 'VEC3', 5126, false, 34962) }),
        JOINTS_0: accessor(b.joints, 'VEC4', 5121, false, 34962),
        WEIGHTS_0: accessor(b.weights, 'VEC4', 5126, false, 34962)
      },
      indices: accessor(b.indices, 'SCALAR', 5123, false, 34963)
    })
  }

  function bake(clip) {
    // Preserve source key times, including the final unwrapped loop key.
    const keys = [...new Set([...clip.frames.map(f => f.time), clip.duration])]
    const ts = [0]
    for (let k = 1; k < keys.length; k++) {
      const span = keys[k] - keys[k - 1]
      const steps = clip.frames.length === 1 ? 1 : Math.max(1, Math.ceil(span * 60 - 1e-5))
      for (let n = 1; n < steps; n++) ts.push(keys[k - 1] + span * n / steps)
      ts.push(keys[k])
    }
    if (ts.some((t, i) => i && Math.fround(ts[i - 1]) >= Math.fround(t))) {
      throw new Error('Key times exceed float32 precision in ' + clip.id)
    }
    // Add samples around sharp bends (especially constrained knees). Using the
    // world-space midpoint keeps steady portions of the clip compact.
    const at = t => points(sample(clip, t, rig, true, false))
    const coarse = ts.splice(1)
    const poses = [at(0)]
    function append(t, p) {
      const start = ts.at(-1), prev = poses.at(-1)
      if (t - start > 1 / 480 && clip.frames.length > 1) {
        const mid = (t + start) / 2, actual = at(mid)
        if (actual.some((v, i) => v.distanceTo(prev[i].clone().lerp(p[i], .5)) > .00035)) {
          append(mid, actual)
          append(t, p)
          return
        }
      }
      ts.push(t)
      poses.push(p)
    }
    for (const t of coarse) append(t, at(t))
    const world = []
    for (const p of poses) {
      if (runnerPose) {
        world.push(runnerPose(p))
        continue
      }
      const rotations = orient(p, world.at(-1) ?? bind)
      // Orient the soles on the first frame even when a clip starts facing
      // backwards. Local X points towards -X in the ankle's bind frame.
      if (!world.length) for (const i of [15, 19]) {
        const toe = difference(p[i + 1], p[i]).normalize()
        const across = toe.clone().cross(Y)
        if (across.lengthSq() > .04) {
          rotations[i] = basis(across, toe, false)
          rotations[i + 1] = rotations[i]
        }
      }
      world.push(rotations)
    }
    // Parallel transport around a closed path can accumulate twist. Distribute
    // that roll about local Y, preserving the direction of each outgoing link.
    if (!runnerPose && clip.loop) for (const i of links) {
      const q = world.at(-1)[i].clone().invert().multiply(world[0][i])
      const angle = 2 * Math.atan2(q.y * (q.w < 0 ? -1 : 1), Math.abs(q.w))
      for (const [k, qs] of world.entries()) {
        qs[i].multiply(new Quaternion().setFromAxisAngle(Y, angle * ts[k] / clip.duration))
      }
    }
    const posesLocal = poses.map((p, k) => local(p, world[k]))
    const anim = { name: clip.id, channels: [], samplers: [],
      extras: { label: clip.name, loop: clip.loop, speed: clip.speed ?? 0 } }
    const time = accessor(ts, 'SCALAR', 5126, true)
    for (const i of names.keys()) for (const path of ['translation', 'rotation']) {
      // Keep identical channel sets across actions. Blender preserves the previous
      // value of a channel omitted by the next action, even if it ought to reset.
      if (path === 'translation' && !translate.has(i)) continue
      if (path === 'rotation' && inherit.has(i)) continue
      const track = posesLocal.map(frame => frame[i][path])
      if (path === 'rotation') {
        let prev = new Quaternion().fromArray(bindLocals[i].rotation)
        for (const v of track) {
          const q = new Quaternion().fromArray(v)
          if (q.dot(prev) < 0) flip(q)
          q.toArray(v)
          prev = q
        }
      }
      const out = accessor(track.flat(), path === 'rotation' ? 'VEC4' : 'VEC3')
      const sampler = anim.samplers.push({ input: time, output: out, interpolation: 'LINEAR' }) - 1
      anim.channels.push({ sampler, target: { node: i, path } })
    }
    doc.animations.push(anim)
  }
  clips.forEach(bake)
  if (runner) for (const mat of Object.values(runner.mat)) mat.dispose()
  doc.buffers = [{ byteLength: offset }]
  const json = new TextEncoder().encode(JSON.stringify(doc))
  const padded = Math.ceil(json.length / 4) * 4
  const result = new Uint8Array(28 + padded + offset)
  const view = new DataView(result.buffer)
  view.setUint32(0, 0x46546c67, true)
  view.setUint32(4, 2, true)
  view.setUint32(8, result.length, true)
  view.setUint32(12, padded, true)
  view.setUint32(16, 0x4e4f534a, true)
  result.set(json, 20)
  result.fill(0x20, 20 + json.length, 20 + padded)
  view.setUint32(20+padded,offset,true)
  view.setUint32(24+padded,0x004e4942,true)
  let cursor = 28 + padded
  for (const chunk of chunks) {
    result.set(chunk,cursor)
    cursor+=chunk.length
  }
  return result
}

// At the pinched end of a cloth panel, coincident vertices can leave a
// zero normal. Reuse a neighbour from the same face and preserve its winding.
function repairNormals(geo) {
  const normal = geo.attributes.normal
  const valid = i => {
    const d = normal.getX(i) ** 2 + normal.getY(i) ** 2 + normal.getZ(i) ** 2
    return Math.abs(d - 1) < 1e-5
  }
  const missing = new Set()
  for (let i = 0; i < normal.count; i++) if (!valid(i)) missing.add(i)
  if (!missing.size) return
  const indices = geo.index?.array
  for (let j = 0; j < (indices?.length ?? normal.count) && missing.size; j += 3) {
    const face = [0, 1, 2].map(k => indices ? indices[j + k] : j + k)
    const good = face.find(valid)
    if (good === undefined) continue
    for (const i of face) if (missing.delete(i)) normal.copyAt(i, normal, good)
  }
  for (const i of missing) normal.setXYZ(i, 0, 1, 0)
}

// The preview's local plate axes differ from the skeleton's bind axes. Bake
// those transforms into the vertices once, then animate each joint by the
// change in the corresponding group rotation relative to the T pose.
function bindRunner(runner, rest, bind, part) {
  runner.update(rest.map(p => p.toArray()))
  runner.root.updateMatrixWorld(true)
  const groups = [runner.hip, runner.waist, runner.torso, runner.collar, runner.head]
  for (const { top, lower, end, start } of runner.limbs) {
    groups[start] = top
    groups[start + 1] = lower
    groups[start + 2] = groups[start + 3] = end
  }
  const materials = Object.values(runner.mat)
  const offsets = groups.map((group, i) => group.quaternion.clone().invert().multiply(bind[i]))
  for (const [i, group] of groups.entries()) {
    // Finger and toe plates share the wrist or ankle group in Studio.
    if (group === groups[i - 1]) continue
    group.traverse(mesh => {
      if (!mesh.isMesh) return
      const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
      repairNormals(geo)
      const material = materials.indexOf(mesh.material)
      if (material < 0) throw new Error('Unregistered Runner material')
      // The waist rotates about p0 in Studio. Its Y axis points from p0
      // to p1, so the spine's inverse bind offset reproduces that pivot
      // exactly while allowing the waist to twist independently of the hip.
      const second = mesh.userData.follow
      part(geo, material, mesh.userData.tip ? i + 1 : i, second ? () => second : undefined)
    })
  }
  runner.root.traverse(node => node.geometry?.dispose())
  return points => {
    runner.update(points.map(p => p.toArray()))
    return groups.map((group, i) => group.quaternion.clone().multiply(offsets[i]).normalize())
  }
}

// In bind space, the four limbs are connected curves with a rounded cap
// at each bend. Every tapered stroke lands on the same joint as the runner.
function stickFigure({ finish, rest, parents, lengths, part, oval, loft, clips }) {
  const ink = finish === 'ink', chalk = finish === 'chalk'
  const cyan = new Color('#5ffaff'), blue = new Color('#398eff'), violet = new Color('#935aff')
  function stroke(i, [a, mid, b]) {
    const parent = parents[i]
    const axis = rest[i].clone().sub(rest[parent]).normalize()
    const rot = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), axis)
    const length = lengths[i]
    const rows = []
    // The rounded caps have the same diameter as the adjacent stroke.
    for (let j = 0; j < 5; j++) {
      const t = Math.max(.016, j * Math.PI / 10)
      rows.push([-a * Math.cos(t), a * Math.sin(t), a * Math.sin(t)])
    }
    for (let k = 0; k <= 8; k++) {
      const t = k / 8
      const r = a * (1 - t) ** 2 + 2 * mid * t * (1 - t) + b * t ** 2
      const bend = ink ? .018 * length * Math.sin(t * Math.PI) : 0
      rows.push([t * length, r, r, bend])
    }
    for (let j = 1; j <= 5; j++) {
      const t = Math.min(Math.PI / 2 - .016, j * Math.PI / 10)
      rows.push([length + b * Math.sin(t), b * Math.cos(t), b * Math.cos(t)])
    }
    // End joints inherit their parent rotation. Across the pelvis and chest
    // the short cross bars may move independently of their parent's local Y.
    const along = y => Math.max(0, Math.min(1, y / length))
    // Avoid twisting a straight shoulder bar with the swinging upper arm.
    const other = i === 5 || i === 13 ? i + 4 : i - 4
    const independent = [5, 9, 13, 17].includes(i) && clips.some(clip => clip.frames.some(({ dirs }) =>
      new Vector3(...dirs[i - 1]).normalize().dot(new Vector3(...dirs[other - 1]).normalize()) > -.99999999))
    const flexible = independent || [1, 3, 4, 8, 12, 16, 20].includes(i)
    const skin = y => {
      const t = along(y)
      // Ease the centre of a symmetric bar a little toward the adjoining
      // limb. Keep the weight below half to avoid a pinch on a 180° turn.
      const softness = [5, 9, 13, 17].includes(i) ? .26 * Math.sin(Math.PI * t) : 0
      return [i, flexible ? t : softness]
    }
    const tint = y => {
      const t = along(y)
      if (i <= 4) return blue.clone().lerp(cyan, Math.min(1, (i - 1 + t) / 2))
      const u = ((i - 5) % 4 + t) / 4
      const left = i < 9 || (i >= 13 && i < 17)
      const start = i >= 13 ? blue : cyan
      return start.clone().lerp(left ? cyan : violet, u)
    }
    loft(parent, 0, rest[parent], rows, { rot, n: 14, skin, tint: finish === 'neon' ? tint : null })
  }
  const trunk = ink
    ? [[47, 39, 40], [40, 44, 50], [50, 37, 23], [23, 27, 32]]
    : chalk ? [[32, 32, 32], [32, 32, 32], [32, 32, 31], [31, 28, 25]]
    : [[20, 18, 18], [18, 20, 22], [22, 16, 13], [13, 12, 12]]
  const legs = ink
    ? [[41, 44, 36], [36, 56, 24], [24, 43, 16], [16, 49, 3]]
    : chalk ? [[30, 30, 30], [30, 30, 30], [30, 30, 30], [30, 35, 34]]
    : [[19, 18, 19], [19, 18, 15], [15, 14, 12], [12, 16, 6]]
  const arms = ink
    ? [[36, 43, 31], [31, 49, 21], [21, 39, 14], [14, 52, 4]]
    : chalk ? [[24, 24, 24], [24, 24, 24], [24, 24, 24], [24, 28, 31]]
    : [[16, 15, 16], [16, 15, 13], [13, 12, 10], [10, 14, 5]]
  for (let i = 1; i <= 20; i++) {
    const profile = i < 5 ? trunk : i < 13 ? arms : legs
    stroke(i, profile[(i - 1) % 4].map(n => n / 1000))
  }

  const head = rest[4]
  const place = (x, y, z) => head.clone().add(new Vector3(x, y, z))
  if (ink) {
    oval(4, 0, head, [.128, .134, .126], undefined, 40)
    const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -.095)
    loft(4, 1, head, [
      [.002, .127, .125], [.004, .131, .129], [.019, .13, .129],
      [.032, .1275, .125], [.035, .122, .12]
    ], { rot: tilt, n: 48 })
    const knot = place(-.081, .026, -.099)
    oval(4, 1, knot, [.027, .024, .024])
    // Both loose ends are solid ribbons, so they read from either side.
    for (const side of [-1, 1]) {
      const pos = [], index = []
      for (let k = 0; k <= 32; k++) {
        const t = k / 32, upper = side > 0
        const x = -(upper ? .282 : .184) * t
        const y = (upper ? .071 : -.062) * t + .027 * Math.sin(t * 7 + side) * t ** .48
        const z = -(upper ? .395 : .526) * t + .016 * Math.sin(8 * t)
        const r = (upper ? .019 : .014) * (1 + .3 * Math.sin(5 * t)) * (1 - .96 * t ** 5)
        const twist = side * .52 * Math.sin(5 * t)
        for (let j = 0; j < 8; j++) {
          const a = j * Math.PI / 4, h = r * Math.cos(a), d = .003 * Math.sin(a)
          const depth = d + h * Math.sin(twist)
          const p = knot.clone().add(new Vector3(x + depth, y + h * Math.cos(twist), z - depth))
          pos.push(...p.toArray())
          if (k) {
            const u = (k - 1) * 8 + j, v = (k - 1) * 8 + (j + 1) % 8
            index.push(u, v, v + 8, u, v + 8, u + 8)
          }
        }
      }
      const last = pos.length / 3 - 8
      for (let j = 1; j < 7; j++) {
        index.push(0, j + 1, j, last, last + j, last + j + 1)
      }
      const ribbon = new BufferGeometry()
      ribbon.setAttribute('position', new Float32BufferAttribute(pos, 3))
      ribbon.setIndex(index)
      ribbon.computeVertexNormals()
      part(ribbon, 1, 4)
    }
  } else if (chalk) {
    oval(4, 0, head, [.137, .141, .137], undefined, 40)
    for (const s of [-1, 1]) oval(4, 1, place(.037 * s, .005, .13), [.012, .023, .009])
    const crown = new Shape()
    const outline = [[-.059, 0], [-.076, .075], [-.031, .046], [0, .097], [.031, .046], [.076, .075], [.059, 0]]
    for (const [i, [x, y]] of outline.entries()) {
      if (i === 0) crown.moveTo(x, y)
      else crown.lineTo(x, y)
    }
    crown.closePath()
    const gold = new ExtrudeGeometry(crown, {
      depth: .022, bevelEnabled: true, bevelThickness: .003, bevelSize: .0025, bevelSegments: 3
    })
    const tilt = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), .22)
    const center = place(-.033, .166, 0)
    gold.translate(0, 0, -.011).applyQuaternion(tilt).translate(...center.toArray())
    part(gold, 2, 4)
    for (const i of [1, 3, 5]) {
      const [x, y] = outline[i]
      oval(4, 2, new Vector3(x, y, 0).applyQuaternion(tilt).add(center), [.0095, .0095, .014])
    }
  } else {
    oval(4, 1, head, [.108, .108, .108], undefined, 40)
    const halo = new TorusGeometry(.112, .01, 14, 64)
    halo.translate(...head.toArray())
    part(halo, 2, 4)
  }
}
