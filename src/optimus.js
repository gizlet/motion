import { BufferGeometry, Float32BufferAttribute } from 'three'
import { builder, paint, profile } from './form.js'

// An original, unbranded study of a second-generation humanoid. Cross-sections
// are in millimetres. The display and exporter share the same joint frames.
const sides = [-1, 1]

// The cranial shell is sectioned in depth. This lets the dark front lens run
// continuously from chin to brow, with a flush reveal at the porcelain rim.
function dome(rows, segments = 36) {
  const positions = [], indices = []
  for (const [i, [z, w, h, y]] of rows.entries()) {
    for (let j = 0; j < segments; j++) {
      const angle = 2 * Math.PI * j / segments
      const sn = Math.sin(angle), cs = Math.cos(angle)
      const x = Math.sign(cs) * Math.abs(cs) ** (1 - .12 * w / 85)
      positions.push(w * x * (1 + sn * .125 - .07 * sn * sn),
        y + h * Math.sign(sn) * Math.abs(sn) ** (1 - .11 * h / 112),
        z - 7 * sn * (h / 112) - 7 * sn * sn * (h / 112) ** 2)
      if (i) {
        const a = (i - 1) * segments + j, b = (i - 1) * segments + (j + 1) % segments
        indices.push(a, b, b + segments, a, b + segments, a + segments)
      }
    }
  }
  const last = (rows.length - 1) * segments
  for (let j = 1; j + 1 < segments; j++) {
    indices.push(0, j + 1, j, last, last + j, last + j + 1)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(positions, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

function helmet({ put, ball, tube }) {
  put('pearl', dome([
    [-92, 6, 8, 12], [-90, 20, 27, 12], [-83, 38, 50, 11],
    [-70, 57, 72, 10], [-53, 71, 90, 9], [-34, 80, 102, 8],
    [-15, 84, 109, 6], [4, 85, 112, 5], [16, 84, 113, 4], [20, 83, 112, 4]
  ]))
  put('titanium', dome([[15, 83, 112, 4], [19, 85, 113, 4], [23, 84, 113, 4]]))
  put('rubber', dome([[20, 84, 112, 4], [24, 84.5, 113, 4], [29, 83, 112, 4]]))
  put('glass', dome([
    [25, 84, 112.5, 4], [33, 83.5, 112, 3], [51, 81, 110, 2],
    [70, 77, 104, 0], [83, 70, 96, -2], [95, 59, 83, -5],
    [104, 45, 67, -7], [110, 27, 43, -8], [112.75, 13, 20, -8], [113.5, 3, 5, -8]
  ], 48))
  for (const s of sides) {
    // Recessed service strip between the two halves of the head.
    tube('joint', [[s * 74, 68, -19], [s * 84, 36, -12], [s * 84.5, 10, -8],
      [s * 81, -18, -7], [s * 71, -46, -10], [s * 59, -69, -9]], 1.2, 16)
    ball('joint', s * 84, 6, 6, 1.35, 6, 5, undefined, 12)
    ball('titanium', s * 85, 6, 6, 1, 2.4, 2.4, undefined, 10)
  }
}

function chest({ loft, rod, tube, box, ball }) {
  loft('joint', [[-263, 75, 69], [-224, 102, 77], [-129, 120, 90],
    [-46, 146, 100], [18, 141, 89], [39, 92, 66]], .84, 28, 2)
  // The leading surface bows forward, tapering into the floating belly plate.
  loft('pearl', [[-256, 81, 70, 5], [-249, 94, 78, 6], [-219, 104, 85, 7],
    [-154, 126, 100, 10], [-102, 144, 108, 10], [-50, 157, 109, 8],
    [-7, 155, 101, 4], [25, 143, 91, 0], [49, 109, 73, -3],
    [58, 82, 63, -4], [58.5, 71, 59, -4]], .77, 36)
  // A recessed optical window, a slim raised neck surround and a pair of
  // parting lines give the front shell scale without lettering or decals.
  loft('joint', [[55, 76, 61, -3], [60, 74, 60, -3], [62, 68, 57, -3]], .95, 24, 2)
  loft('steel', [[62, 65, 57, -3], [64, 65, 57, -3]], .97, 24, 1)
  box('joint', 0, -43, 115, 56, 9.5, 6, 3)
  box('glass', 0, -43, 118, 43, 5.5, 2, .8)
  for (const s of sides) {
    ball('titanium', s * 17, -43, 119.2, 1.35, 1.35, .42, undefined, 10)
    tube('steel', [[78 * s, 40, 64], [112 * s, 10, 77], [125 * s, -51, 83],
      [117 * s, -107, 83], [92 * s, -177, 80], [66 * s, -244, 72]], 1, 16)
  }
  // Scapular cover and the dark inset along the back of the chassis.
  loft('porcelain', [[-209, 71, 14, -77], [-192, 91, 26, -80],
    [-118, 109, 33, -88], [-35, 116, 37, -88], [17, 106, 31, -80],
    [37, 91, 17, -71]], .63, 24, 2)
  box('rubber', 0, -61, -122, 36, 108, 8, 4)
  for (let i = 0; i < 9; i++) box('steel', 0, -21 - 9 * i, -126.1, 23, 2.5, 1)
  for (const s of sides) {
    rod('rubber', [s * 137, 0, 0], [s * 189, 0, 0], 56, 49, 20)
    rod('titanium', [s * 156, 0, 0], [s * 163, 0, 0], 54)
    tube('steel', [[s * 86, 47, -51], [s * 126, 15, -52], [s * 149, -45, -41],
      [s * 139, -98, -38], [s * 119, -158, -30], [s * 94, -231, -22]], 1.65, 16)
    tube('steel', [[s * 83, 19, -101], [s * 94, -46, -115],
      [s * 88, -130, -111], [s * 68, -187, -102]], 1.45, 14)
  }
}

// A thin articulated boot. Two plates meet across a dark, transverse flex line.
function boot({ loft, rod, tube, distal }) {
  loft('rubber', [[-68, 48, 92, 18], [-66, 58, 99, 19], [-55, 62, 100, 19],
    [-45, 61, 99, 19], [-35, 56, 95, 19]], .63, 24, 2)
  loft('joint', [[-53, 61, 95, 18], [-34, 58, 91, 19],
    [-9, 50, 69, 8], [11, 47, 57, 2], [26, 39, 44]], .76, 24)
  loft('pearl', [[-50, 58, 93, 24], [-45, 62, 95, 24],
    [-28, 63, 94, 25], [-21, 62, 90, 21], [-19, 59, 85, 20]], .72, 24, 2)
  loft('rubber', [[-19, 57, 83, 18], [-16, 55, 80, 17], [-10, 51, 76, 15]], .74, 24, 2)
  for (const s of sides) {
    rod('rubber', [41 * s, 0, 0], [55 * s, 0, 0], 28, 26, 16)
    rod('steel', [55 * s, 0, 0], [57 * s, 0, 0], 17, 16, 16)
    rod('joint', [57 * s, 0, 0], [58 * s, 0, 0], 10, 10, 12)
    tube('rubber', [[56 * s, -27, -31], [61 * s, -31, -7], [63 * s, -34, 22], [62 * s, -36, 49], [58 * s, -37, 73], [53 * s, -39, 89]], 1.5)
  }
  distal()
  loft('rubber', [[-67, 51, 31, 133], [-65, 62, 39, 137], [-54, 63, 42, 138],
    [-44, 61, 40, 138]], .60, 20, 2)
  loft('porcelain', [[-51, 59, 38, 140], [-45, 62, 39, 140],
    [-30, 59, 36, 137], [-22, 48, 25, 128], [-21, 39, 17, 123]], .63, 20, 2)
}

function hand({ loft, rod, ball, tube, distal }, side) {
  // Palms face each other. The index finger and thumb are on the +Z side.
  loft('rubber', [[-11, 28, 30], [2, 30, 30], [16, 26, 32],
    [34, 24, 40], [65, 20, 40], [81, 16, 38]], .67, 16, 2)
  loft('porcelain', [[15, 12, 26, 0, 12 * side], [26, 14, 35, 0, 12 * side],
    [55, 12, 39, 0, 12 * side], [70, 8, 36, 0, 10 * side]], .72, 16, 2)
  for (const z of [-20, 0, 20]) {
    tube('steel', [[24 * side, 24, z * .76], [26 * side, 36, z], [20 * side, 65, z]], 1.15, 7)
  }
  const thumb = [[-5 * side, 25, 30], [-18 * side, 44, 49], [-31 * side, 66, 52], [-33 * side, 81, 47]]
  for (let i = 0; i < 3; i++) {
    rod(i === 1 ? 'pearl' : 'joint', thumb[i], thumb[i + 1], 11 - i, 10 - i, 10)
    ball('rubber', ...thumb[i + 1], 10 - i, 10 - i, 10 - i, undefined, 10)
  }
  distal()
  for (let j = 0; j < 4; j++) {
    const z = (j - 1.5) * 20
    const h = [123, 139, 146, 139][j], curl = [25, 22, 19, 17][j]
    const joints = [[0, 71, z], [-side * 3, 99, z * 1.04],
      [-side * curl * .51, h - 16, z * 1.06], [-side * curl, h, z * 1.05]]
    for (let i = 0; i < 3; i++) {
      const [x, y, off] = joints[i], next = joints[i + 1]
      const r = 8.7 - i * .7
      rod('rubber', joints[i], next, r, r - .3, 10)
      ball('joint', x, y, off, r + .1, r + .2, r + .2, undefined, 10)
      if (i < 2) {
        const a = [x + side * 4, y + 4, off], b = [next[0] + side * 4, next[1] - 4, next[2]]
        rod('pearl', a, b, 6.7 - .5 * i, 6.4 - .5 * i, 10)
      }
    }
    ball('rubber', ...joints[3], 7, 8, 7, undefined, 10)
  }
}

function bearing({ rod }, width, radius, y) {
  rod('joint', [-width, y, 0], [width, y, 0], radius, radius, 20)
  for (const s of sides) {
    const disk = (m, x, r, t) => rod(m, [x * s, y, 0], [(x + t) * s, y, 0], r, r * .97, 16)
    disk('rubber', width - 2, radius * .89, 3)
    disk('steel', width + 1, radius * .57, 1.7)
    disk('joint', width + 2.7, radius * .46, 1.2)
    disk('titanium', width + 3.9, radius * .12, 1)
  }
}

function arm(make, start, side) {
  const top = make(({ loft, ball, rod, tube, put }) => {
    ball('joint', -9 * side, 0, 0, 57, 58, 60, undefined, 24)
    // The lateral cap is sectioned along the axle, giving a clean dividing
    // line between the fixed inner bearing and the outer ceramic cover.
    const cap = (m, rows) => put(m, profile(rows, .97, 28), 0, 0, 0, [0, 0, -side * Math.PI / 2])
    cap('rubber', [[-34, 55, 56], [-24, 62, 61], [0, 66, 66], [12, 65, 66]])
    cap('steel', [[9, 66, 67], [12, 67, 67], [15, 67, 66]])
    cap('pearl', [[13, 66, 67], [20, 69, 68], [34, 67, 66], [54, 58, 57],
      [67, 43, 43], [74, 24, 25], [76, 8, 8]])
    loft('rubber', [[40, 44, 48], [80, 49, 50], [115, 46, 48],
      [202, 42, 43], [258, 37, 39], [293, 33, 36]], .93, 20)
    loft('porcelain', [[76, 51, 54], [93, 54, 56], [163, 50, 52],
      [220, 44, 47], [241, 41, 44]], .94, 24)
    tube('steel', [[52 * side, 94, 12], [49 * side, 157, 13], [42 * side, 225, 12]], 1.2)
    rod('joint', [0, 235, 0], [0, 260, 0], 40, 39, 18)
  })
  const lower = make(parts => {
    const { loft, tube, rod } = parts
    bearing(parts, 41, 38, 0)
    loft('joint', [[-4, 32, 32], [47, 41, 42], [108, 41, 42], [221, 30, 31], [256, 26, 27]], .87, 20)
    loft('pearl', [[31, 41, 45, 0, 2 * side], [52, 48, 53, 1, 4 * side],
      [97, 49, 55, 1, 4 * side], [155, 44, 48, 2, 3 * side],
      [215, 35, 36, 2, 1 * side], [229, 31, 33, 1]], .91, 22)
    tube('steel', [[50 * side, 63, -8], [53 * side, 102, -8], [47 * side, 157, -7], [35 * side, 218, -6]], 1.1)
    for (const y of [233, 246]) rod('steel', [0, y, 0], [0, y + 4, 0], 30, 30, 18)
  })
  return { start, leg: false, top, lower, end: make(parts => hand(parts, side)) }
}

function leg(make, start, side) {
  const top = make(({ loft, tube, rod, ball }) => {
    ball('joint', 0, 0, 0, 68, 64, 72, undefined, 24)
    loft('rubber', [[0, 60, 67], [68, 64, 70], [239, 51, 59],
      [366, 40, 43], [439, 37, 37]], .89, 20)
    loft('rubber', [[35, 69, 76], [44, 72, 77], [50, 71, 76]], .88, 22, 2)
    loft('pearl', [[47, 71, 76, 1], [77, 73, 80, 1], [135, 70, 78, 2],
      [234, 59, 68, 3], [332, 48, 55, 4], [384, 44, 49, 5], [393, 38, 46, 4]], .88, 24)
    tube('steel', [[67 * side, 73, -23], [64 * side, 150, -26], [53 * side, 235, -25],
      [44 * side, 332, -18], [40 * side, 384, -14]], 1.45, 17)
    rod('joint', [0, 389, 0], [0, 405, 0], 45, 44, 20)
    rod('steel', [0, 402, 0], [0, 406, 0], 45, 45, 18)
  })
  const lower = make(parts => {
    const { loft, rod, tube, box } = parts
    bearing(parts, 49, 47, 0)
    loft('rubber', [[0, 44, 44], [80, 49, 47], [139, 54, 49, -4],
      [265, 35, 38, -4], [330, 32, 32, -1], [403, 23, 25], [424, 24, 26]], .93, 20)
    loft('porcelain', [[43, 48, 55, 2], [76, 57, 60, -2], [142, 60, 67, -5],
      [187, 56, 62, -5], [243, 48, 53, -4], [306, 40, 46, -2],
      [330, 39, 43, -2]], .92, 24)
    // A thin shin seam and paired exposed linkages under the calf shell.
    tube('steel', [[52 * side, 74, 17], [56 * side, 145, 18], [49 * side, 214, 19],
      [36 * side, 299, 17], [30 * side, 326, 13]], 1.45, 14)
    for (const t of sides) {
      rod('joint', [27 * t, 320, -24], [29 * t, 375, -27], 10, 8.6, 12)
      rod('titanium', [29 * t, 373, -27], [25 * t, 412, -20], 5.9, 5, 12)
      box('joint', 25 * t, 408, -12, 20, 26, 27, 4, [-.22, 0, 0])
    }
    loft('joint', [[328, 39, 42, -2], [337, 38, 41, -2], [343, 33, 36]], .92, 24, 1)
    rod('steel', [0, 343, 0], [0, 347, 0], 33, 32, 18)
    rod('joint', [0, 389, 0], [0, 418, 0], 32, 25, 18)
  })
  return { start, leg: true, top, lower, end: make(boot) }
}

export function optimus(root) {
  const mat = {
    pearl: paint(0xe4e7eb, .34, .16),
    porcelain: paint(0xd7dde5, .39, .16),
    glass: paint(0x0b101a, .205, .42),
    rubber: paint(0x11151c, .62, .08),
    joint: paint(0x292e35, .38, .38),
    steel: paint(0x545e69, .34, .58),
    titanium: paint(0xa1aab3, .30, .67)
  }
  const make = builder(root, mat)
  const head = make(helmet)
  const collar = make(({ loft, tube }) => {
    loft('rubber', [[-65, 64, 50], [-35, 51, 45], [6, 44, 41], [52, 42, 41], [68, 40, 39]], .94, 22)
    for (let j = 0; j < 4; j++) {
      const y = -22 + j * 13
      loft('joint', [[y, 48 - j, 45 - j], [y + 4, 48 - j, 45 - j]], .97, 20, 1)
    }
    for (const s of sides) tube('steel', [[47 * s, -35, -10], [40 * s, 3, -15], [35 * s, 52, -21]], 3.2, 9)
  })
  const torso = make(chest)
  const waist = make(({ loft }) => {
    loft('rubber', [[11, 103, 80], [74, 107, 83], [122, 83, 68], [177, 89, 69],
      [220, 98, 74], [251, 95, 73]], .78, 24)
    for (let i = 0; i < 6; i++) {
      const y = 77 + i * 19, w = 102 - 17 * Math.sin(i * .58)
      loft('joint', [[y, w, .8 * w], [y + 3, w + 2, .8 * w + 2], [y + 8, w, .8 * w]], .82, 20, 2)
    }
  })
  const hip = make(({ loft, rod, ball }) => {
    loft('joint', [[-73, 48, 43], [-52, 103, 71], [0, 138, 87], [61, 131, 88],
      [78, 118, 84]], .71, 24)
    loft('pearl', [[-59, 51, 49, 19], [-19, 118, 77, 19], [33, 147, 94, 10],
      [72, 133, 89, 6], [80, 113, 82, 5]], .77, 28)
    for (const s of sides) {
      rod('rubber', [124 * s, 16, 0], [148 * s, 16, 0], 55, 52, 20)
      rod('steel', [146 * s, 16, 0], [151 * s, 16, 0], 39, 36, 20)
      ball('joint', 149 * s, 17, 0, 4, 21, 21, undefined, 12)
    }
  })
  return { mat, head, collar, torso, waist, hip,
    limbs: [arm(make, 5, -1), arm(make, 9, 1), leg(make, 13, -1), leg(make, 17, 1)] }
}
