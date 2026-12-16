import {
  BufferGeometry, Color, Float32BufferAttribute, Matrix4, Quaternion, SphereGeometry, Vector3
} from 'three'
import { sample, validate } from './motion.js'

// The same binary layout is used by Studio and by the command-line exporter.
export function encodeGlb(pack,finish=0) {
  const {rig,clips}=validate(pack)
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

  // Sprint chassis. All parts live in bind space, grouped by material. Hard
  // shells follow one bone. The flexible trunk uses two weights per ring.
  const shell = 0, mint = 1, coral = 2, suit = 3, lens = 4, glow = 5, alloy = 6, trim = 7
  const colors = [
    ['Ceramic pearl', '#f0f4fc', .19, .26],
    ['Lagoon L', '#23d8c0', .24, .31],
    ['Coral R', '#ff6948', .19, .28],
    ['Midnight weave', '#26334a', .13, .5],
    ['Visor', '#0b1b31', .48, .2],
    ['Eye lights', '#89fff2', .06, .23],
    ['Titanium', '#889ab7', .58, .31],
    ['Seals', '#141e32', .11, .55]
  ]
  if (finish === 1 || finish === 2) {
    colors[shell][1] = finish === 1 ? '#2b354b' : '#ff6637'
    colors[glow][1] = finish === 1 ? '#e0ff5c' : '#fff2b2'
    colors[suit][1] = '#101822'
  }
  const batches = colors.map(([name, hex, metallicFactor, roughnessFactor], i) => {
    doc.materials.push({
      name,
      pbrMetallicRoughness: {
        baseColorFactor: [...new Color(hex).toArray(), 1], metallicFactor, roughnessFactor
      },
      ...(i === glow && { emissiveFactor: finish===1 ? [.77,.94,.11] : finish===2 ? [.94,.89,.58] : [.12, .95, .83] })
    })
    return { position: [], normal: [], joints: [], weights: [], indices: [] }
  })
  function part(geo, material, bone, skin) {
    const batch = batches[material], start = batch.position.length / 3
    if (start + geo.attributes.position.count > 65535) throw new Error('GLB index range exceeded')
    for (const i of geo.index.array) batch.indices.push(start + i)
    batch.position.push(...geo.attributes.position.array)
    batch.normal.push(...geo.attributes.normal.array)
    for (let i = 0; i < geo.attributes.position.count; i++) {
      const [end, w] = skin?.(i) ?? [0, 0]
      batch.joints.push(bone, end, 0, 0)
      batch.weights.push(1 - w, w, 0, 0)
    }
    geo.dispose()
  }
  const at = (i, x, y, z) => rest[i].clone().add(new Vector3(x, y, z))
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
    const pos = [], indices = []
    for (const [row, [y, rx, rz, z = 0, rake = 0]] of rows.entries()) {
      for (let j = 0; j < n; j++) {
        const a = 2 * Math.PI * j / n
        const u = signedPow(Math.sin(a), round), v = signedPow(Math.cos(a), round)
        const pt = new Vector3(u * rx, y + v * rake, v * rz + z).multiplyScalar(size)
        if (rot) pt.applyQuaternion(rot)
        pos.push(...pt.add(center).toArray())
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
    geo.setIndex(indices)
    geo.computeVertexNormals()
    part(geo, mat, bone, skin && (i => skin(rows[Math.floor(i / n)][0])))
  }

  // Rigid pieces are sculpted in millimetres around a joint in the T pose.
  function shellAt(i, mat, rows, opts = {}) {
    const { offset = [0, 0, 0], ...restOpts } = opts
    loft(i, mat, at(i, ...offset.map(x => x / 1000)), rows, { size: .001, ...restOpts })
  }
  const fraction = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)))
  const helmet = { n: 40, round: .86 }
  shellAt(4, shell, [
    [-103, 39, 44, 1], [-100, 60, 64], [-88, 78, 81],
    [-66, 94, 95], [-41, 101, 104], [6, 105, 109], [44, 102, 105],
    [69, 93, 96], [86, 79, 82], [99, 58, 63], [106, 36, 40], [109, 9, 10]
  ], helmet)
  shellAt(4, trim, [
    [-52, 99, 102, 1, 2], [-49, 104, 108, 1, 1], [2, 109, 113],
    [46, 104, 109], [51, 101, 104], [53, 94, 102]
  ], helmet)
  shellAt(4, lens, [
    [-49, 99, 105, 1], [-45, 106, 111, 2], [-34, 109, 115, 2],
    [5, 111, 118, 2], [37, 108, 114, 2], [46, 104, 109, 2], [49, 99, 105]
  ], helmet)
  // A matching bevel along the underside catches light in profile.
  shellAt(4, alloy, [[-66, 92, 95], [-63, 97, 98], [-59, 97, 100], [-58, 94, 97]], helmet)
  for (const sign of [-1, 1]) {
    const color = sign > 0 ? mint : coral
    const sideRot = rotate(Y, X.clone().multiplyScalar(sign))
    const sideDisc = (mat, pos, radius, depth, joint, y = 0, z = 0) => {
      const r = radius, d = depth
      shellAt(joint, mat, [
        [-d, .86 * r, .86 * r], [-.6 * d, r, r], [.6 * d, r, r], [d, .86 * r, .86 * r]
      ], { rot: sideRot, offset: [pos * sign, y, z], n: 20 })
    }
    sideDisc(trim, 108, 44, 8, 4)
    sideDisc(shell, 116, 36, 6, 4)
    sideDisc(color, 122, 25, 3, 4)
    sideDisc(trim, 125, 16, 2, 4)
    sideDisc(glow, 127, 8, 1.6, 4)
    const tilt = new Quaternion().setFromAxisAngle(Y, sign * .22)
    shellAt(4, glow, [
      [-20, 3, 2], [-17, 8, 4], [-12, 9, 5], [11, 9, 5], [17, 8, 4], [20, 3, 2]
    ], { n: 14, offset: [sign * 37, 0, 117.2], rot: tilt })
    for (let j = 0; j < 3; j++) {
      oval(4, suit, at(4, sign * (.038 + j * .009), -.076, .087 - j * .00395),
        [.0025, .0075, .004], new Quaternion().setFromAxisAngle(Z, sign * -.28), 10)
    }
  }

  // Neck, collar and floating abdominal plates follow the spine as it flexes.
  const spine = lengths[1] * 1000, back = lengths[2] * 1000
  const shoulder = lengths[5] * 1000
  const neck = lengths[3] * 1000
  shellAt(2, trim, [
    [-22, 44, 44], [16, 45, 43], [40, 34, 34], [neck, 32, 33], [neck + 36, 35, 36]
  ], { skin: y => [3, fraction(0, neck, y)] })
  shellAt(3, alloy, [[-14, 35, 35], [-11, 38, 38], [-3, 38, 38], [0, 35, 35]])
  shellAt(3, suit, [[0, 32, 32], [21, 34, 34], [38, 39, 39], [57, 39, 39]])
  shellAt(2, alloy, [[-4, 73, 68], [21, 66, 62], [27, 55, 53]], { round: .84 })
  shellAt(2, trim, [[19, 56, 55], [31, 54, 52], [35, 44, 44]])
  shellAt(2, glow, [[29, 54, 52], [32, 54, 52]])
  shellAt(0, suit, [
    [-58, 68, 63], [-43, 102, 80], [-8, 123, 92], [39, 128, 89],
    [63, 114, 79], [70, 91, 68]
  ], { round: .71 })
  shellAt(0, shell, [
    [35, 125, 91, 0, -12], [40, 132, 95, 0, -12], [56, 131, 94, 0, -10],
    [66, 124, 86, 0, -10], [68, 102, 80, 0, -10]
  ], { round: .72 })
  shellAt(0, trim, [
    [40, 99, 75], [.44 * spine, 95, 70], [.72 * spine, 83, 66],
    [spine, 91, 70], [spine + 57, 107, 80]
  ], { round: .82, skin: y => [1, fraction(44, spine, y)] })
  for (const [height, width] of [[.53, 95], [.72, 89], [.91, 92]]) {
    const h = spine * height
    shellAt(0, suit, [
      [h - 17, width - 11, 62, 0, -6], [h - 12, width, 75, 0, -6],
      [h + 10, width, 75, 0, -6], [h + 15, width - 10, 67, 0, -6]
    ], { round: .76, skin: y => [1, fraction(45, spine, y)] })
  }
  const breast = { n: 28, round: .78, skin: y => [2, fraction(.28 * back, back, y)] }
  shellAt(1, suit, [
    [-14, 89, 64], [23, 105, 79], [.56 * back, 135, 90],
    [.88 * back, 153, 87], [back, 142, 78]
  ], breast)
  shellAt(1, alloy, [
    [16, 95, 76, 0, -9], [25, 110, 84, 0, -10],
    [50, 115, 86, 0, -12], [64, 106, 75, 0, -10]
  ], breast)
  shellAt(1, shell, [
    [32, 99, 77, 2, -16], [44, 115, 90, 2, -21],
    [.56 * back, 149, 100, 6, -9], [.78 * back, 160, 103, 6, -5],
    [.95 * back, 156, 95, 3], [back + 11, 135, 82], [back + 21, 77, 56]
  ], breast)
  for (const [mat, z, r, h] of [[trim, 104, 27, 6], [alloy, 110, 22, 3], [lens, 113, 19, 3], [glow, 116, 12, 3]]) {
    shellAt(1, mat, [[-h, r, r], [h, r, r]], {
      offset: [0, back * .72, z], rot: rotate(Y, Z), skin: () => [2, fraction(.28, 1, .72)]
    })
  }
  for (const s of [1, -1]) {
    const color = s > 0 ? mint : coral
    const arm = s > 0 ? 5 : 9, leg = s > 0 ? 13 : 17
    const limb = (i, mat, rows, round = .87) => {
      const rot = rotate(Y, difference(rest[i + 1], rest[i]).normalize())
      shellAt(i, mat, rows.map(([u, ...a]) => [u * lengths[i + 1] * 1000, ...a]), { rot, round, n: 16 })
    }
    const joint = (i, w) => oval(i, trim, rest[i], [w, w, w])
    const cuff = (i, mat, start, end, r) => limb(i, mat, [
      [start, r - 3, r - 3], [start + .009, r, r], [end - .009, r, r], [end, r - 3, r - 3]
    ])
    // Air intakes on the shell sit in front of the shoulder pivot.
    for (let j = 0; j < 3; j++) {
      const x = s * (90 + j * 9)
      shellAt(2, j === 0 ? color : suit, [[-10, 2, 2], [-8, 3.2, 3.2], [8, 3.2, 3.2], [10, 2, 2]],
        { offset: [x, -28, 92 - 4 * j], rot: new Quaternion().setFromAxisAngle(Z, -.38 * s), n: 10 })
    }
    // Connector spindle between the shoulder bar and shoulder bearing.
    shellAt(2, suit, [
      [shoulder - 80, 29, 36], [shoulder - 54, 35, 38], [shoulder - 28, 39, 40], [shoulder, 34, 35]
    ], { rot: rotate(Y, X.clone().multiplyScalar(s)), skin: y => [arm, fraction(shoulder - 69, shoulder, y)] })
    joint(arm, .044)
    limb(arm, suit, [[0, 47, 47], [.18, 42, 44], [.57, 32, 34], [.94, 27, 27]])
    limb(arm, shell, [
      [-.17, 22, 22], [-.14, 38, 38], [-.08, 51, 53], [.02, 59, 60], [.13, 58, 58],
      [.22, 53, 53], [.28, 45, 47, 0, -7], [.30, 38, 39, 0, -7]
    ])
    cuff(arm, color, .295, .351, 45)
    limb(arm, shell, [[.387, 37, 39], [.44, 41, 42], [.60, 40, 40], [.77, 34, 35], [.79, 31, 31]])
    cuff(arm, alloy, .767, .818, 34)
    joint(arm + 1, .034)
    const lower = arm + 1
    limb(lower, suit, [[0, 27, 29], [.33, 33, 31], [.91, 25, 24], [1, 23, 24]])
    limb(lower, color, [
      [.1, 33, 34], [.14, 43, 45], [.27, 48, 48], [.53, 44, 43, 0, -10],
      [.68, 37, 35, 0, -10], [.86, 31, 31]
    ])
    limb(lower, shell, [
      [.51, 44, 43, 0, -14], [.56, 46, 45, 0, -14], [.78, 39, 38, 0, -9], [.85, 34, 35]
    ])
    cuff(lower, trim, .84, .93, 34)
    cuff(lower, color, .91, .95, 32)
    const hand = arm + 2
    joint(hand, .026)
    limb(hand, suit, [
      [.02, 25, 23], [.21, 34, 28], [.48, 36, 31], [.78, 35, 30],
      [.98, 29, 26], [1.08, 18, 19]
    ], .69)
    limb(hand, shell, [[.19, 33, 27], [.26, 37, 30], [.49, 38, 32], [.55, 36, 30]], .66)
    oval(hand, trim, at(hand, .048 * s, 0, .029), [.029, .018, .018])
    oval(hand + 1, trim, rest[hand + 1], [.015, .026, .024])

    joint(leg, .059)
    limb(leg, suit, [[0, 55, 57], [.16, 60, 62], [.58, 48, 49], [.97, 35, 36]])
    limb(leg, shell, [
      [.14, 59, 62, 0, 9], [.24, 64, 67, 0, 6], [.48, 60, 64],
      [.74, 48, 54, 0, -9], [.81, 43, 47, 0, -10]
    ])
    cuff(leg, color, .785, .848, 46)
    joint(leg + 1, .044)
    const shin = leg + 1
    limb(shin, suit, [[0, 38, 38], [.3, 39, 42], [.86, 29, 29], [1, 27, 27]])
    limb(shin, color, [
      [.088, 42, 46, 0, -8], [.135, 52, 56, 0, -10], [.29, 54, 60, -3],
      [.52, 47, 51, 0, -14], [.65, 40, 42, 0, -16]
    ])
    limb(shin, shell, [
      [.55, 46, 50, 0, -16], [.59, 46, 49, 0, -16],
      [.81, 37, 39, 0, -4], [.86, 34, 36, 0, -2]
    ])
    cuff(shin, color, .86, .91, 36)
    cuff(shin, trim, .91, .953, 35)
    const foot = leg + 2
    joint(foot, .035)
    shellAt(foot, trim, [[5, 40, 41], [18, 41, 42], [30, 37, 38], [32, 33, 34]])
    shellAt(foot, color, [[18, 42, 42], [25, 41, 41]])
    shellAt(foot, shell, [
      [-54, 49, 112, 58], [-42, 51, 115, 59], [-23, 50, 110, 58, -9],
      [3, 44, 77, 30, -19], [22, 38, 45, 3], [24, 33, 40, 2]
    ], { round: .69 })
    shellAt(foot, trim, [
      [-23, 44, 92, 48, -12], [-12, 44, 90, 48, -11], [9, 38, 77, 32, -18]
    ], { round: .63 })
    shellAt(foot, color, [[-57, 53, 117, 58], [-45, 52, 116, 58]], { round: .64 })
    shellAt(foot + 1, trim, [
      [-68, 47, 109, 58], [-65, 53, 118, 57], [-56, 53, 118, 57]
    ], { offset: difference(rest[foot], rest[foot + 1]).multiplyScalar(1000).toArray(), round: .64 })
  }

  for (const [material, b] of batches.entries()) {
    doc.meshes[0].primitives.push({
      material,
      attributes: {
        POSITION: accessor(b.position, 'VEC3', 5126, true, 34962),
        NORMAL: accessor(b.normal, 'VEC3', 5126, false, 34962),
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
    if (clip.loop) for (const i of links) {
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
      if (path === 'translation' && ![0, 1, 3, ...branches].includes(i)) continue
      if (path === 'rotation' && ends.includes(i)) continue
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
